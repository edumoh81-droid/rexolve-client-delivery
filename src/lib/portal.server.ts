import "@tanstack/react-start/server-only";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ensureCertificate } from "@/lib/certificates.server";
import { isProjectUnlocked } from "@/lib/delivery-rules";
import { logActivity, resolveDelivery, toBrowserUrl } from "@/lib/delivery.server";
import { STORAGE_BUCKET, type CertificateSnapshot, type FileCategory } from "@/lib/types";

export type PortalDelivery =
  | { state: "unavailable"; reason: "invalid" | "revoked" | "expired" | "unavailable" }
  | {
      state: "ok";
      brand: { productName: string; tagline: string; supportEmail: string | null };
      project: {
        name: string;
        reference: string;
        clientName: string;
        clientOrganization: string | null;
        description: string | null;
        deliveryDate: string | null;
        status: "ready" | "delivered";
        previewUrl: string | null;
        videoUrl: string | null;
        deliveryInstructions: string | null;
      };
      files: {
        id: string;
        name: string;
        description: string | null;
        category: FileCategory;
        sizeBytes: number;
        mimeType: string | null;
      }[];
      previews: { id: string; kind: "screenshot" | "video"; url: string; caption: string | null }[];
      certificate: { verificationCode: string; issuedAt: string; snapshot: CertificateSnapshot } | null;
    };

const ACCESS_LOG_GAP_MS = 30 * 60 * 1000;

export async function loadDelivery(rawToken: string, track: boolean): Promise<PortalDelivery> {
  const resolved = await resolveDelivery(rawToken);
  if (!resolved.ok) return { state: "unavailable", reason: resolved.reason };
  const { project, token } = resolved;
  if (!isProjectUnlocked(project)) return { state: "unavailable", reason: "unavailable" };

  const [filesResult, previewsResult, settingsResult, certificateResult] = await Promise.all([
    supabaseAdmin
      .from("project_files")
      .select("id, name, description, category, size_bytes, mime_type")
      .eq("project_id", project.id)
      .order("sort_order")
      .order("created_at"),
    supabaseAdmin
      .from("project_previews")
      .select("id, kind, storage_path, caption")
      .eq("project_id", project.id)
      .order("sort_order")
      .order("created_at"),
    supabaseAdmin.from("admin_settings").select("product_name, tagline, support_email").maybeSingle(),
    supabaseAdmin.from("delivery_certificates").select("*").eq("project_id", project.id).maybeSingle(),
  ]);
  if (filesResult.error || previewsResult.error || settingsResult.error || certificateResult.error) {
    throw new Error("Could not load delivery details");
  }
  const files = filesResult.data;
  const previews = previewsResult.data;
  const settings = settingsResult.data;
  const certificate = certificateResult.data;

  let previewUrls: { id: string; kind: "screenshot" | "video"; url: string; caption: string | null }[] = [];
  if (previews && previews.length > 0) {
    const { data: signed, error } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .createSignedUrls(
        previews.map((p) => p.storage_path),
        60 * 60,
      );
    if (error || !signed) throw new Error("Could not prepare project previews");
    previewUrls = previews.map((p, i) => {
      const url = signed[i]?.signedUrl;
      if (!url) throw new Error("Could not prepare project previews");
      return {
        id: p.id,
        kind: p.kind === "video" ? ("video" as const) : ("screenshot" as const),
        url: toBrowserUrl(url),
        caption: p.caption,
      };
    });
  }

  if (track) {
    const last = token.last_accessed_at ? new Date(token.last_accessed_at).getTime() : 0;
    const { error } = await supabaseAdmin
      .from("delivery_tokens")
      .update({ access_count: token.access_count + 1, last_accessed_at: new Date().toISOString() })
      .eq("id", token.id);
    if (error) throw new Error("Could not update delivery access details");
    if (Date.now() - last > ACCESS_LOG_GAP_MS) {
      await logActivity({ project_id: project.id, type: "link_accessed", actor: "client", message: "Delivery link opened" });
    }
  }

  return {
    state: "ok",
    brand: {
      productName: settings?.product_name ?? "Rexolve Drop",
      tagline: settings?.tagline ?? "Your project. Delivered securely.",
      supportEmail: settings?.support_email ?? null,
    },
    project: {
      name: project.name,
      reference: project.reference,
      clientName: project.client_name,
      clientOrganization: project.client_organization,
      description: project.description,
      deliveryDate: project.delivery_date,
      status: project.status === "delivered" ? "delivered" : "ready",
      previewUrl: project.preview_url,
      videoUrl: project.video_url,
      deliveryInstructions: project.delivery_instructions,
    },
    files: (files ?? []).map((f) => ({
      id: f.id,
      name: f.name,
      description: f.description,
      category: f.category,
      sizeBytes: f.size_bytes,
      mimeType: f.mime_type,
    })),
    previews: previewUrls,
    certificate: certificate
      ? {
          verificationCode: certificate.verification_code,
          issuedAt: certificate.issued_at,
          snapshot: certificate.snapshot as unknown as CertificateSnapshot,
        }
      : null,
  };
}

export type DownloadResult = { ok: true; url: string; name: string } | { ok: false; error: string };

export async function createDownload(input: { token: string; fileId: string }): Promise<DownloadResult> {
  const resolved = await resolveDelivery(input.token);
  if (!resolved.ok) return { ok: false, error: "This delivery link is no longer active." };
  const { project, token } = resolved;
  if (!isProjectUnlocked(project)) return { ok: false, error: "This delivery isn't available yet." };
  const { data: file, error: fileError } = await supabaseAdmin
    .from("project_files")
    .select("id, name, storage_path")
    .eq("id", input.fileId)
    .eq("project_id", project.id)
    .maybeSingle();
  if (fileError) return { ok: false, error: "Could not check the requested file." };
  if (!file) return { ok: false, error: "File not found." };
  const downloadName = file.name.split("/").pop() ?? file.name;
  const { data: signed, error } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(file.storage_path, 300, { download: downloadName });
  if (error || !signed) {
    console.error("signed url failed", error?.message);
    return { ok: false, error: "Could not prepare the download. Please try again." };
  }
  const { error: logError } = await supabaseAdmin.from("download_logs").insert({
    project_id: project.id,
    file_id: file.id,
    delivery_token_id: token.id,
    file_name: file.name,
    project_reference: project.reference,
  });
  if (logError) {
    console.error("download log failed", logError.message);
    return { ok: false, error: "Could not record this download. Please try again." };
  }
  try {
    await logActivity({
      project_id: project.id,
      type: "file_downloaded",
      actor: "client",
      message: `Downloaded ${file.name}`,
    });
  } catch {
    return {
      ok: false,
      error: "The download was recorded, but project activity could not be saved. No download link was issued.",
    };
  }
  if (!project.delivered_at) {
    const { error: projectError } = await supabaseAdmin
      .from("projects")
      .update({ delivered_at: new Date().toISOString(), status: "delivered" })
      .eq("id", project.id)
      .is("delivered_at", null);
    if (projectError) {
      console.error("delivery status update failed", projectError.message);
      throw new Error("Could not update delivery status");
    }
  }
  return { ok: true, url: toBrowserUrl(signed.signedUrl), name: file.name };
}

export async function issueClientCertificate(rawToken: string) {
  const resolved = await resolveDelivery(rawToken);
  if (!resolved.ok) return { ok: false as const, error: "This delivery link is no longer active." };
  if (!isProjectUnlocked(resolved.project)) {
    return { ok: false as const, error: "The certificate is available once the delivery is ready." };
  }
  const cert = await ensureCertificate(resolved.project, "client");
  return {
    ok: true as const,
    certificate: {
      verificationCode: cert.verification_code,
      issuedAt: cert.issued_at,
      snapshot: cert.snapshot as unknown as CertificateSnapshot,
    },
  };
}

export async function lookupCertificate(code: string) {
  const { data, error } = await supabaseAdmin
    .from("delivery_certificates")
    .select("issued_at, snapshot")
    .eq("verification_code", code.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new Error("Could not verify the certificate");
  if (!data) return { valid: false as const };
  const snapshot = data.snapshot as unknown as CertificateSnapshot;
  return {
    valid: true as const,
    projectName: snapshot.project_name,
    reference: snapshot.reference,
    deliveryDate: snapshot.delivery_date,
    issuedAt: data.issued_at,
  };
}
