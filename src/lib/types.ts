import type { Database } from "@/integrations/supabase/types";

type Tables = Database["public"]["Tables"];
export type Project = Tables["projects"]["Row"];
export type ProjectInsert = Tables["projects"]["Insert"];
export type ProjectFile = Tables["project_files"]["Row"];
export type ProjectPreview = Tables["project_previews"]["Row"];
export type Payment = Tables["payments"]["Row"];
export type DeliveryToken = Tables["delivery_tokens"]["Row"];
export type DownloadLog = Tables["download_logs"]["Row"];
export type Activity = Tables["project_activity"]["Row"];
export type Certificate = Tables["delivery_certificates"]["Row"];
export type AdminSettings = Tables["admin_settings"]["Row"];
export type FileCategory = Database["public"]["Enums"]["file_category"];
export type ProjectStatus = Database["public"]["Enums"]["project_status"];
export type PaymentStatus = Database["public"]["Enums"]["payment_status"];
export type PaymentTxStatus = Database["public"]["Enums"]["payment_tx_status"];

export const STORAGE_BUCKET = "project-files";

export const FILE_CATEGORIES: { value: FileCategory; label: string; hint: string }[] = [
  { value: "source", label: "Project source", hint: "Source code archives, backend and frontend files" },
  { value: "documentation", label: "Documentation", hint: "User, installation and technical guides" },
  { value: "other", label: "Other deliverables", hint: "Design assets and additional resources" },
];

export type CertificateSnapshot = {
  client_name: string;
  client_organization: string | null;
  project_name: string;
  reference: string;
  delivery_date: string;
  issuer: string;
  note: string | null;
  ownership_terms: string | null;
  deliverables: { name: string; category: FileCategory; size_bytes: number }[];
};
