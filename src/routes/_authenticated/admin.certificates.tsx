import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Award, Download, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, LoadError, PageHeader, Panel, PanelHeader, RowsSkeleton } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { issueProjectCertificate } from "@/lib/admin.functions";
import { certificatesQuery, projectsQuery } from "@/lib/admin-data";
import { buildCertificatePdf } from "@/lib/certificate-pdf";
import { formatDate } from "@/lib/format";
import type { Certificate, CertificateSnapshot } from "@/lib/types";
import { downloadBlob } from "@/lib/upload";

export const Route = createFileRoute("/_authenticated/admin/certificates")({
  head: () => ({ meta: [{ title: "Certificates — Rexolve Drop" }] }),
  component: CertificatesPage,
});

function CertificatesPage() {
  const queryClient = useQueryClient();
  const certificates = useQuery(certificatesQuery);
  const projects = useQuery(projectsQuery);
  const issue = useServerFn(issueProjectCertificate);
  const [downloading, setDownloading] = useState<string | null>(null);

  const issueMutation = useMutation({
    mutationFn: (projectId: string) => issue({ data: { projectId } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["certificates"] });
      toast.success("Certificate issued");
    },
    onError: (e) => toast.error(e.message),
  });

  const issuedFor = new Set((certificates.data ?? []).map((c) => c.project_id));
  const eligible = (projects.data ?? []).filter((p) => (p.status === "ready" || p.status === "delivered") && !issuedFor.has(p.id));

  async function download(c: Certificate) {
    setDownloading(c.id);
    try {
      const snapshot = c.snapshot as unknown as CertificateSnapshot;
      const blob = await buildCertificatePdf({ snapshot, verificationCode: c.verification_code, issuedAt: c.issued_at });
      downloadBlob(blob, `${snapshot.reference}-delivery-certificate.pdf`);
    } catch {
      toast.error("We couldn't create the PDF. Please try again.");
    }
    setDownloading(null);
  }

  return (
    <div>
      <PageHeader
        title="Certificates"
        description="Delivery certificates confirm that a project was handed over. They don't transfer ownership unless you add terms in Settings."
      />

      {eligible.length > 0 ? (
        <Panel className="mb-5">
          <PanelHeader title="Ready for a certificate" description="Ready and delivered projects that don't have a certificate yet." />
          <ul className="divide-y">
            {eligible.map((p) => (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{p.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{p.reference}</p>
                </div>
                <Button size="sm" disabled={issueMutation.isPending} onClick={() => issueMutation.mutate(p.id)}>
                  {issueMutation.isPending && issueMutation.variables === p.id ? <Loader2 className="animate-spin" /> : <Award />}
                  Issue certificate
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel>
        <PanelHeader title="Issued certificates" />
        {certificates.isPending ? (
          <RowsSkeleton />
        ) : certificates.isError ? (
          <LoadError message="We couldn't load certificates. Refresh to try again." />
        ) : certificates.data.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No certificates issued"
            description="A certificate can be issued once a project is ready, by you or by the client from their delivery page."
          />
        ) : (
          <ul className="divide-y">
            {certificates.data.map((c) => {
              const s = c.snapshot as unknown as CertificateSnapshot;
              return (
                <li key={c.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{s.project_name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {s.client_name}
                      {s.client_organization ? ` · ${s.client_organization}` : ""}
                    </p>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground">{c.verification_code}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.reference} · issued {formatDate(c.issued_at)}
                  </p>
                  <Button size="sm" variant="outline" disabled={downloading === c.id} onClick={() => void download(c)}>
                    {downloading === c.id ? <Loader2 className="animate-spin" /> : <Download />}
                    Download PDF
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
