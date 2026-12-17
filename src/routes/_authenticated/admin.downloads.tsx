import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { EmptyState, LoadError, PageHeader, Panel, RowsSkeleton } from "@/components/admin/page";
import { downloadsQuery } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/downloads")({
  head: () => ({ meta: [{ title: "Download activity — Rexolve Drop" }] }),
  component: DownloadsPage,
});

function DownloadsPage() {
  const downloads = useQuery(downloadsQuery);
  return (
    <div>
      <PageHeader title="Download activity" description="Each file a client has downloaded, with the project and delivery link used." />
      <Panel>
        {downloads.isPending ? (
          <RowsSkeleton />
        ) : downloads.isError ? (
          <LoadError message="We couldn't load download activity. Refresh to try again." />
        ) : downloads.data.length === 0 ? (
          <EmptyState
            icon={Download}
            title="No downloads yet"
            description="Once a client downloads a file from their delivery page, it's recorded here."
          />
        ) : (
          <ul className="divide-y">
            <li className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_9rem_10rem_10rem] gap-4 px-5 py-2.5 text-xs font-semibold text-muted-foreground lg:grid">
              <span>File</span>
              <span>Project</span>
              <span>Reference</span>
              <span>Delivery access</span>
              <span>Downloaded</span>
            </li>
            {downloads.data.map((d) => (
              <li key={d.id} className="grid gap-1.5 px-5 py-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_9rem_10rem_10rem] lg:items-center lg:gap-4">
                <p className="truncate text-sm font-semibold text-foreground">{d.file_name}</p>
                <Link
                  to="/admin/projects/$projectId"
                  params={{ projectId: d.project_id }}
                  search={{ tab: "history" }}
                  className="truncate text-sm text-foreground hover:underline"
                >
                  {d.projects?.name ?? "Project"}
                </Link>
                <p className="font-mono text-xs text-muted-foreground">{d.project_reference}</p>
                <p className="font-mono text-xs text-muted-foreground">
                  {d.delivery_token_id ? `Link ${d.delivery_token_id.slice(0, 8)}` : "—"}
                </p>
                <p className="text-xs text-muted-foreground">{formatDateTime(d.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
