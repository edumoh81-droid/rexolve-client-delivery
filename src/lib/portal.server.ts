import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ensureCertificate } from "@/lib/certificates.server";
import { isProjectUnlocked, resolvePaymentAmount } from "@/lib/delivery-rules";
import { logActivity, resolveDelivery, toBrowserUrl } from "@/lib/delivery.server";
import { createCheckout, flutterwaveStatus } from "@/lib/flutterwave.server";
import { settlePayment } from "@/lib/payments.server";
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
        hasClientEmail: boolean;
        description: string | null;
        deliveryDate: string | null;
        status: "ready" | "delivered";
        previewUrl: string | null;
        videoUrl: string | null;
        deliveryInstructions: string | null;
      };
      payment: {
        currency: string;
        total: number;
        paid: number;
        outstanding: number;
        status: "unpaid" | "partial" | "paid";
        required: boolean;
        allowPartial: boolean;
        minPartial: number | null;
        onlineEnabled: boolean;
      };
      unlocked: boolean;
      unlockedAt: string | null;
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

  const [{ data: files }, { data: previews }, { data: settings }, { data: certificate }] = await Promise.all([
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

  let previewUrls: { id: string; kind: "screenshot" | "video"; url: string; caption: string | null }[] = [];
  if (previews && previews.length > 0) {
    const { data: signed } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .createSignedUrls(
        previews.map((p) => p.storage_path),
        60 * 60,
      );
    previewUrls = previews.flatMap((p, i) => {
      const url = signed?.[i]?.signedUrl;
      if (!url) return [];
      return [{ id: p.id, kind: p.kind === "video" ? ("video" as const) : ("screenshot" as const), url: toBrowserUrl(url), caption: p.caption }];
    });
  }

  if (track) {
    const last = token.last_accessed_at ? new Date(token.last_accessed_at).getTime() : 0;
    await supabaseAdmin
      .from("delivery_tokens")
      .update({ access_count: token.access_count + 1, last_accessed_at: new Date().toISOString() })
      .eq("id", token.id);
    if (Date.now() - last > ACCESS_LOG_GAP_MS) {
      await logActivity({
        project_id: project.id,
        type: "link_accessed",
        actor: "client",
        message: "Delivery link opened",
      });
    }
  }

  const unlocked = isProjectUnlocked(project);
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
      hasClientEmail: Boolean(project.client_email),
      description: project.description,
      deliveryDate: project.delivery_date,
      status: project.status === "delivered" ? "delivered" : "ready",
      previewUrl: project.preview_url,
      videoUrl: project.video_url,
      // Instructions can contain credentials or setup steps, so they stay hidden until unlock.
      deliveryInstructions: unlocked ? project.delivery_instructions : null,
    },
    payment: {
      currency: project.currency,
      total: Number(project.total_price),
      paid: Number(project.amount_paid_offline) + Number(project.amount_paid_online),
      outstanding: Number(project.outstanding_balance ?? 0),
      status: project.payment_status,
      required: project.payment_required,
      allowPartial: project.allow_partial_payments,
      minPartial: project.min_partial_amount === null ? null : Number(project.min_partial_amount),
      onlineEnabled: flutterwaveStatus().secretKey,
    },
    unlocked,
    unlockedAt: project.unlocked_at,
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

export type StartPaymentResult = { ok: true; link: string; txRef: string } | { ok: false; error: string };

export async function startPayment(input: {
  token: string;
  amount?: number | undefined;
  email?: string | undefined;
  origin: string;
}): Promise<StartPaymentResult> {
  const resolved = await resolveDelivery(input.token);
  if (!resolved.ok) return { ok: false, error: "This delivery link is no longer active." };
  const { project, token } = resolved;
  if (!flutterwaveStatus().secretKey) {
    return { ok: false, error: "Online payment is not available yet. Please contact your project manager." };
  }
  const amount = resolvePaymentAmount({
    outstanding: Number(project.outstanding_balance ?? 0),
    allowPartial: project.allow_partial_payments,
    minPartial: project.min_partial_amount === null ? null : Number(project.min_partial_amount),
    requested: input.amount,
  });
  if (!amount.ok) return { ok: false, error: amount.error };
  const email = project.client_email || input.email;
  if (!email) return { ok: false, error: "Enter your email address to continue." };

  const txRef = `${project.reference}-${randomBytes(8).toString("hex")}`;
  const { error } = await supabaseAdmin.from("payments").insert({
    project_id: project.id,
    delivery_token_id: token.id,
    tx_ref: txRef,
    amount: amount.amount,
    currency: project.currency,
    payer_email: email,
  });
  if (error) {
    console.error("payment insert failed", error.message);
    return { ok: false, error: "Could not start the payment. Please try again." };
  }
  await logActivity({
    project_id: project.id,
    type: "payment_initiated",
    actor: "client",
    message: `Payment of ${project.currency} ${amount.amount.toFixed(2)} started`,
    metadata: { tx_ref: txRef, amount: amount.amount },
  });
  try {
    const link = await createCheckout({
      txRef,
      amount: amount.amount,
      currency: project.currency,
      redirectUrl: `${input.origin}/delivery/return`,
      customer: { email, name: project.client_name || project.client_organization || "Client" },
      title: "Rexolve Drop",
      description: `${project.name} (${project.reference})`,
    });
    return { ok: true, link, txRef };
  } catch (e) {
    await supabaseAdmin
      .from("payments")
      .update({ status: "failed", failure_reason: "Checkout could not be started", updated_at: new Date().toISOString() })
      .eq("tx_ref", txRef);
    await logActivity({
      project_id: project.id,
      type: "payment_failed",
      actor: "system",
      message: "Payment could not be started with the provider",
      metadata: { tx_ref: txRef },
    });
    return { ok: false, error: e instanceof Error ? e.message : "Could not start the payment." };
  }
}

export async function checkPayment(input: { token: string; txRef: string; cancelled: boolean }) {
  const resolved = await resolveDelivery(input.token);
  if (!resolved.ok) return { status: "unknown" as const };
  const { data: payment } = await supabaseAdmin
    .from("payments")
    .select("project_id")
    .eq("tx_ref", input.txRef)
    .maybeSingle();
  // A reference from another project tells the caller nothing.
  if (!payment || payment.project_id !== resolved.project.id) return { status: "unknown" as const };
  const result = await settlePayment(input.txRef, { cancelledHint: input.cancelled });
  return { status: result.status };
}

export type DownloadResult = { ok: true; url: string; name: string } | { ok: false; error: string };

export async function createDownload(input: { token: string; fileId: string }): Promise<DownloadResult> {
  const resolved = await resolveDelivery(input.token);
  if (!resolved.ok) return { ok: false, error: "This delivery link is no longer active." };
  const { project, token } = resolved;
  if (!isProjectUnlocked(project)) {
    return { ok: false, error: "These files unlock once the outstanding balance is paid." };
  }
  const { data: file } = await supabaseAdmin
    .from("project_files")
    .select("id, name, storage_path")
    .eq("id", input.fileId)
    .eq("project_id", project.id)
    .maybeSingle();
  if (!file) return { ok: false, error: "File not found." };
  const { data: signed, error } = await supabaseAdmin.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(file.storage_path, 120, { download: file.name });
  if (error || !signed) {
    console.error("signed url failed", error?.message);
    return { ok: false, error: "Could not prepare the download. Please try again." };
  }
  await supabaseAdmin.from("download_logs").insert({
    project_id: project.id,
    file_id: file.id,
    delivery_token_id: token.id,
    file_name: file.name,
    project_reference: project.reference,
  });
  await logActivity({
    project_id: project.id,
    type: "file_downloaded",
    actor: "client",
    message: `Downloaded ${file.name}`,
  });
  if (!project.delivered_at) {
    await supabaseAdmin
      .from("projects")
      .update({ delivered_at: new Date().toISOString(), status: "delivered" })
      .eq("id", project.id)
      .is("delivered_at", null);
  }
  return { ok: true, url: toBrowserUrl(signed.signedUrl), name: file.name };
}

export async function issueClientCertificate(rawToken: string) {
  const resolved = await resolveDelivery(rawToken);
  if (!resolved.ok) return { ok: false as const, error: "This delivery link is no longer active." };
  if (!isProjectUnlocked(resolved.project)) {
    return { ok: false as const, error: "The certificate is available after delivery is unlocked." };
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
  const { data } = await supabaseAdmin
    .from("delivery_certificates")
    .select("issued_at, snapshot")
    .eq("verification_code", code.trim().toUpperCase())
    .maybeSingle();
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
