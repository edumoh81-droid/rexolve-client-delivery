import "@tanstack/react-start/server-only";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ensureCertificate } from "@/lib/certificates.server";
import { decryptToken, encryptToken, generateToken, hashToken, logActivity } from "@/lib/delivery.server";
import { isProjectUnlocked } from "@/lib/delivery-rules";

export async function readDeliveryLink(projectId: string) {
  const { data, error } = await supabaseAdmin
    .from("delivery_tokens")
    .select("*")
    .eq("project_id", projectId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new Error("Could not read the delivery link");
  if (!data) return { active: null };
  return {
    active: {
      id: data.id,
      token: decryptToken(data.token_ciphertext),
      expiresAt: data.expires_at,
      createdAt: data.created_at,
      accessCount: data.access_count,
      lastAccessedAt: data.last_accessed_at,
    },
  };
}

export async function revokeLink(projectId: string) {
  const { data, error } = await supabaseAdmin
    .from("delivery_tokens")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("project_id", projectId)
    .eq("status", "active")
    .select("id");
  if (error) throw new Error("Could not revoke the delivery link");
  let activityWarning: string | null = null;
  if (data && data.length > 0) {
    try {
      await logActivity({ project_id: projectId, type: "link_revoked", actor: "admin", message: "Delivery link revoked" });
    } catch {
      activityWarning = "The delivery link was revoked, but its activity entry could not be saved.";
    }
  }
  return { revoked: data?.length ?? 0, activityWarning };
}

export async function createLink(projectId: string, expiryDays: number | null) {
  const { data: project, error: projectError } = await supabaseAdmin
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .maybeSingle();
  if (projectError) throw new Error("Could not check the project");
  if (!project) throw new Error("Project not found");
  const token = generateToken();
  const tokenHash = hashToken(token);
  const tokenCiphertext = encryptToken(token);
  const expiresAt = expiryDays ? new Date(Date.now() + expiryDays * 86_400_000).toISOString() : null;
  const { data: revokedCount, error } = await supabaseAdmin.rpc("rotate_delivery_link", {
    p_project_id: projectId,
    p_token_hash: tokenHash,
    p_token_ciphertext: tokenCiphertext,
    p_expires_at: expiresAt,
  });
  if (error || revokedCount === null) {
    throw new Error("Could not create the delivery link; no existing link was changed.");
  }
  let activityWarning: string | null = null;
  try {
    await logActivity({
      project_id: projectId,
      type: revokedCount > 0 ? "link_regenerated" : "link_created",
      actor: "admin",
      message: revokedCount > 0 ? "Delivery link regenerated; the old link stopped working" : "Delivery link created",
    });
  } catch {
    activityWarning = "The new delivery link was created, but its activity entry could not be saved.";
  }
  try {
    const deliveryLink = await readDeliveryLink(projectId);
    if (!deliveryLink.active) throw new Error("No active link was returned");
    return { ...deliveryLink, activityWarning };
  } catch {
    throw new Error("The delivery link was created, but could not be loaded. Refresh the page to check it.");
  }
}

export async function clearPasswordChangeFlag(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", userId)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("Could not finish updating the administrator profile");
}

export async function issueForProject(projectId: string) {
  const { data: project, error } = await supabaseAdmin
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw new Error("Could not load the project");
  if (!project) throw new Error("Project not found");
  if (!isProjectUnlocked(project)) throw new Error("A certificate can be issued once the project is marked ready.");
  const cert = await ensureCertificate(project, "admin");
  return { id: cert.id };
}

export async function listAdminUsers() {
  const { data: roles, error: roleError } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");
  if (roleError) throw new Error("Could not list administrator roles");
  const ids = (roles ?? []).map((r) => r.user_id);
  if (ids.length === 0) return [];
  const { data: profiles, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("id, email, full_name, must_change_password, created_at")
    .in("id", ids)
    .order("created_at");
  if (profileError) throw new Error("Could not list administrator profiles");
  return profiles ?? [];
}

export async function createAdminUser(input: { email: string; fullName: string; password: string }) {
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
  });
  if (error || !data.user) {
    return { ok: false as const, error: error?.message ?? "Could not create the administrator." };
  }
  const id = data.user.id;
  try {
    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .insert({ id, email: input.email, full_name: input.fullName, must_change_password: true });
    if (profileError) throw profileError;

    const { error: roleError } = await supabaseAdmin.from("user_roles").insert({ user_id: id, role: "admin" });
    if (roleError) throw roleError;
  } catch {
    const { error: cleanupError } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (cleanupError) {
      console.error("administrator creation rollback failed", cleanupError.message);
      return {
        ok: false as const,
        error: "Administrator setup failed and the new account could not be rolled back. Contact the system owner.",
      };
    }
    return { ok: false as const, error: "Could not finish creating the administrator." };
  }
  return { ok: true as const };
}
