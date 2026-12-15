import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ensureCertificate } from "@/lib/certificates.server";
import { decryptToken, encryptToken, generateToken, hashToken, logActivity } from "@/lib/delivery.server";
import { flutterwaveStatus } from "@/lib/flutterwave.server";
import { settlePayment } from "@/lib/payments.server";

export async function readDeliveryLink(projectId: string) {
  const { data } = await supabaseAdmin
    .from("delivery_tokens")
    .select("*")
    .eq("project_id", projectId)
    .eq("status", "active")
    .maybeSingle();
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

export async function revokeLink(projectId: string, log = true) {
  const { data } = await supabaseAdmin
    .from("delivery_tokens")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("project_id", projectId)
    .eq("status", "active")
    .select("id");
  if (log && data && data.length > 0) {
    await logActivity({ project_id: projectId, type: "link_revoked", actor: "admin", message: "Delivery link revoked" });
  }
  return { revoked: data?.length ?? 0 };
}

export async function createLink(projectId: string, expiryDays: number | null) {
  const { data: project } = await supabaseAdmin.from("projects").select("id").eq("id", projectId).maybeSingle();
  if (!project) throw new Error("Project not found");
  const previous = await revokeLink(projectId, false);
  const token = generateToken();
  const expiresAt = expiryDays ? new Date(Date.now() + expiryDays * 86_400_000).toISOString() : null;
  const { error } = await supabaseAdmin.from("delivery_tokens").insert({
    project_id: projectId,
    token_hash: hashToken(token),
    token_ciphertext: encryptToken(token),
    expires_at: expiresAt,
  });
  if (error) throw new Error("Could not create the delivery link");
  await logActivity({
    project_id: projectId,
    type: previous.revoked > 0 ? "link_regenerated" : "link_created",
    actor: "admin",
    message: previous.revoked > 0 ? "Delivery link regenerated; the old link stopped working" : "Delivery link created",
  });
  return readDeliveryLink(projectId);
}

export function integrationStatus() {
  const flw = flutterwaveStatus();
  return { flutterwaveKey: flw.secretKey, flutterwaveWebhook: flw.webhookHash, email: false };
}

export async function recheck(paymentId: string) {
  const { data } = await supabaseAdmin.from("payments").select("tx_ref").eq("id", paymentId).maybeSingle();
  if (!data) throw new Error("Payment not found");
  const result = await settlePayment(data.tx_ref);
  return { status: result.status };
}

export async function issueForProject(projectId: string) {
  const { data: project } = await supabaseAdmin.from("projects").select("*").eq("id", projectId).maybeSingle();
  if (!project) throw new Error("Project not found");
  if (!project.unlocked_at) throw new Error("A certificate can be issued once the project is unlocked.");
  const cert = await ensureCertificate(project, "admin");
  return { id: cert.id };
}

export async function listAdminUsers() {
  const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin");
  const ids = (roles ?? []).map((r) => r.user_id);
  if (ids.length === 0) return [];
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, email, full_name, must_change_password, created_at")
    .in("id", ids)
    .order("created_at");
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
  const { error: profileError } = await supabaseAdmin
    .from("profiles")
    .insert({ id, email: input.email, full_name: input.fullName, must_change_password: true });
  const { error: roleError } = await supabaseAdmin.from("user_roles").insert({ user_id: id, role: "admin" });
  if (profileError || roleError) {
    await supabaseAdmin.auth.admin.deleteUser(id);
    return { ok: false as const, error: "Could not finish creating the administrator." };
  }
  return { ok: true as const };
}

const FIRST_ADMIN_EMAIL = "edumoh@drop.admin";

/** Runs once: creates the first administrator, then permanently switches itself off. */
export async function bootstrapFirstAdmin() {
  const { data: settings } = await supabaseAdmin
    .from("admin_settings")
    .select("first_admin_bootstrapped")
    .maybeSingle();
  if (!settings || settings.first_admin_bootstrapped) return { created: false };
  const password = process.env["ADMIN_INITIAL_PASSWORD"];
  if (!password) return { created: false };
  const result = await createAdminUser({ email: FIRST_ADMIN_EMAIL, fullName: "Edumoh", password });
  if (!result.ok) {
    console.error("first admin bootstrap failed", result.error);
    return { created: false };
  }
  await supabaseAdmin.from("admin_settings").update({ first_admin_bootstrapped: true }).eq("id", true);
  return { created: true };
}

/** Runs once: sets the first administrator's password to the one the owner asked for. */
export async function applyOwnerPasswordReset() {
  const { data: settings } = await supabaseAdmin
    .from("admin_settings")
    .select("owner_password_reset_applied")
    .maybeSingle();
  if (!settings || settings.owner_password_reset_applied) return { applied: false };
  const password = process.env["ADMIN_PASSWORD_RESET"];
  if (!password) return { applied: false };
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("email", FIRST_ADMIN_EMAIL)
    .maybeSingle();
  if (!profile) return { applied: false };
  const { error } = await supabaseAdmin.auth.admin.updateUserById(profile.id, { password });
  if (error) {
    console.error("owner password reset failed", error.message);
    return { applied: false };
  }
  await supabaseAdmin.from("profiles").update({ must_change_password: false }).eq("id", profile.id);
  await supabaseAdmin.from("admin_settings").update({ owner_password_reset_applied: true }).eq("id", true);
  return { applied: true };
}
