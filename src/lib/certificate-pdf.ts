import { format } from "date-fns";
import { FILE_CATEGORIES, type CertificateSnapshot } from "@/lib/types";
import { formatBytes } from "@/lib/format";

/** Builds the delivery certificate in the browser from the saved snapshot. */
export async function buildCertificatePdf(input: {
  snapshot: CertificateSnapshot;
  verificationCode: string;
  issuedAt: string;
}): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const { snapshot: s } = input;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = 210;
  const M = 20;
  const ink: [number, number, number] = [20, 22, 48];
  const muted: [number, number, number] = [105, 110, 135];
  const blue: [number, number, number] = [35, 20, 255];

  doc.setFillColor(...ink);
  doc.rect(0, 0, W, 46, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("rexolve", M, 25);
  const wordWidth = doc.getTextWidth("rexolve");
  doc.setFillColor(...blue);
  doc.roundedRect(M + wordWidth + 3, 17.5, 24, 10, 5, 5, "F");
  doc.setFontSize(12);
  doc.text("DROP", M + wordWidth + 15, 24.4, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(190, 195, 220);
  doc.text("Your project. Delivered securely.", M, 34);

  let y = 66;
  doc.setTextColor(...muted);
  doc.setFontSize(9);
  doc.text("CERTIFICATE OF DELIVERY", M, y);
  y += 11;
  doc.setTextColor(...ink);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  const title = doc.splitTextToSize(s.project_name, W - M * 2) as string[];
  doc.text(title, M, y);
  y += title.length * 9 + 4;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(...muted);
  const intro = doc.splitTextToSize(
    `This certifies that the project deliverables listed below were delivered by ${s.issuer} to ${s.client_name || "the client"}${
      s.client_organization ? ` (${s.client_organization})` : ""
    }.`,
    W - M * 2,
  ) as string[];
  doc.text(intro, M, y);
  y += intro.length * 5.5 + 8;

  const rows: [string, string][] = [
    ["Client", s.client_name || "—"],
    ...(s.client_organization ? ([["Organization", s.client_organization]] as [string, string][]) : []),
    ["Project reference", s.reference],
    ["Delivery date", format(new Date(s.delivery_date), "d MMMM yyyy")],
    ["Verification code", input.verificationCode],
  ];
  doc.setDrawColor(225, 227, 238);
  for (const [label, value] of rows) {
    doc.setFontSize(9);
    doc.setTextColor(...muted);
    doc.text(label.toUpperCase(), M, y);
    doc.setFontSize(11);
    doc.setTextColor(...ink);
    doc.setFont("helvetica", "bold");
    doc.text(value, M + 52, y);
    doc.setFont("helvetica", "normal");
    y += 3.5;
    doc.line(M, y, W - M, y);
    y += 7;
  }

  y += 4;
  doc.setFontSize(9);
  doc.setTextColor(...muted);
  doc.text("DELIVERABLES", M, y);
  y += 7;
  doc.setFontSize(10);
  if (s.deliverables.length === 0) {
    doc.text("No files were attached to this delivery.", M, y);
    y += 6;
  }
  for (const d of s.deliverables) {
    if (y > 250) {
      doc.addPage();
      y = 25;
    }
    const group = FILE_CATEGORIES.find((c) => c.value === d.category)?.label ?? "Deliverable";
    doc.setTextColor(...ink);
    const name = (doc.splitTextToSize(d.name, 110) as string[])[0] ?? d.name;
    doc.text(name, M, y);
    doc.setTextColor(...muted);
    doc.text(`${group} · ${formatBytes(d.size_bytes)}`, W - M, y, { align: "right" });
    y += 6;
  }

  const closing = [s.ownership_terms, s.note].filter((t): t is string => Boolean(t));
  for (const text of closing) {
    y += 4;
    if (y > 245) {
      doc.addPage();
      y = 25;
    }
    doc.setFontSize(9);
    doc.setTextColor(...muted);
    const lines = doc.splitTextToSize(text, W - M * 2) as string[];
    doc.text(lines, M, y);
    y += lines.length * 4.5;
  }

  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text(
    `Issued ${format(new Date(input.issuedAt), "d MMMM yyyy")} · This certificate confirms delivery of the listed files.`,
    M,
    285,
  );
  return doc.output("blob");
}
