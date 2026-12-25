import "@tanstack/react-start/server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isDeliveryExpired } from "@/lib/delivery-rules";
import type { DeliveryToken, Project } from "@/lib/types";

export function generateToken() {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function encryptionKey(): Buffer {
  const raw = process.env["DELIVERY_TOKEN_ENC_KEY"];
  if (!raw) throw new Error("DELIVERY_TOKEN_ENC_KEY is not set");
  return createHash("sha256").update(raw).digest();
}

/** Stored so an administrator can show the link and QR again; lookups always use the hash. */
export function encryptToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ct = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64");
}

export function decryptToken(stored: string) {
  const buf = Buffer.from(stored, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), buf.subarray(0, 12));
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString("utf8");
}

export type ResolvedDelivery =
  | { ok: true; token: DeliveryToken; project: Project }
  | { ok: false; reason: "invalid" | "revoked" | "expired" | "unavailable" };

/** The delivery link is the client's only credential: every portal action starts here. */
export async function resolveDelivery(rawToken: string): Promise<ResolvedDelivery> {
  const { data: token, error } = await supabaseAdmin
    .from("delivery_tokens")
    .select("*")
    .eq("token_hash", hashToken(rawToken))
    .maybeSingle();
  if (error) throw new Error("Could not check the delivery link");
  if (!token) return { ok: false, reason: "invalid" };
  if (token.status !== "active") return { ok: false, reason: "revoked" };
  if (isDeliveryExpired(token.expires_at, Date.now())) {
    return { ok: false, reason: "expired" };
  }
  const { data: project, error: projectError } = await supabaseAdmin
    .from("projects")
    .select("*")
    .eq("id", token.project_id)
    .maybeSingle();
  if (projectError) throw new Error("Could not load the project");
  if (!project || project.status === "draft" || project.status === "archived") {
    return { ok: false, reason: "unavailable" };
  }
  return { ok: true, token, project };
}

export async function logActivity(entry: {
  project_id: string;
  type: string;
  actor: "admin" | "client" | "system";
  message: string;
  metadata?: Record<string, string | number | boolean | null>;
}) {
  const { error } = await supabaseAdmin.from("project_activity").insert({
    project_id: entry.project_id,
    type: entry.type,
    actor: entry.actor,
    message: entry.message,
    metadata: entry.metadata ?? {},
  });
  if (error) {
    console.error("activity log failed", error.message);
    throw new Error("Could not record project activity");
  }
}

/** Signed URLs come back on the server's backend address; the browser needs the public one. */
export function toBrowserUrl(url: string) {
  const serverBase = process.env["SUPABASE_URL"]?.replace(/\/+$/, "");
  const publicBase = (import.meta.env["VITE_SUPABASE_URL"] as string | undefined)?.replace(/\/+$/, "");
  if (serverBase && publicBase && serverBase !== publicBase && url.startsWith(serverBase)) {
    return publicBase + url.slice(serverBase.length);
  }
  return url;
}
