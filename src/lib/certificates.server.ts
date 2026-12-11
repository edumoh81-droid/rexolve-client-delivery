import { randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { logActivity } from "@/lib/delivery.server";
import type { Certificate, CertificateSnapshot, Project } from "@/lib/types";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function verificationCode() {
  const bytes = randomBytes(12);
  let out = "";
  for (let i = 0; i < 12; i++) {
    out += ALPHABET[(bytes[i] ?? 0) % ALPHABET.length];
    if (i % 4 === 3 && i < 11) out += "-";
  }
  return `RXD-${out}`;
}

/** Issues the certificate once per project; later calls return the same one. */
export async function ensureCertificate(project: Project, actor: "admin" | "client"): Promise<Certificate> {
  const { data: existing } = await supabaseAdmin
    .from("delivery_certificates")
    .select("*")
    .eq("project_id", project.id)
    .maybeSingle();
  if (existing) return existing;

  const [{ data: files }, { data: settings }] = await Promise.all([
    supabaseAdmin
      .from("project_files")
      .select("name, category, size_bytes")
      .eq("project_id", project.id)
      .order("category")
      .order("sort_order"),
    supabaseAdmin.from("admin_settings").select("*").maybeSingle(),
  ]);
  const snapshot: CertificateSnapshot = {
    client_name: project.client_name,
    client_organization: project.client_organization,
    project_name: project.name,
    reference: project.reference,
    delivery_date: project.delivery_date ?? (project.unlocked_at ?? new Date().toISOString()).slice(0, 10),
    issuer: settings?.certificate_issuer ?? "Rexolve Drop",
    note: settings?.certificate_note ?? null,
    ownership_terms: settings?.certificate_ownership_terms ?? null,
    deliverables: (files ?? []).map((f) => ({ name: f.name, category: f.category, size_bytes: f.size_bytes })),
  };
  const { data: created, error } = await supabaseAdmin
    .from("delivery_certificates")
    .insert({ project_id: project.id, verification_code: verificationCode(), snapshot })
    .select("*")
    .single();
  if (error || !created) {
    const { data: again } = await supabaseAdmin
      .from("delivery_certificates")
      .select("*")
      .eq("project_id", project.id)
      .maybeSingle();
    if (again) return again;
    throw new Error("Could not issue the certificate");
  }
  await logActivity({
    project_id: project.id,
    type: "certificate_issued",
    actor,
    message: "Delivery certificate issued",
  });
  return created;
}
