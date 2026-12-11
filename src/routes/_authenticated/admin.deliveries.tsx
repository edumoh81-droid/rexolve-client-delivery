import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Link2 } from "lucide-react";
import { Pill } from "@/components/admin/badges";
import { EmptyState, LoadError, PageHeader, Panel, RowsSkeleton } from "@/components/admin/page";
import { tokensQuery } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/deliveries")({
  head: () => ({ meta: [{ title: "Deliveries — Rexolve Drop" }] }),
  component: DeliveriesPage,
});

function DeliveriesPage() {
  const tokens = useQuery(tokensQuery);
  return (
    <div>
      <PageHeader title="Deliveries" description="Every client link you've issued, and whether it's still open." />
      <Panel>
        {tokens.isPending ? (
          <RowsSkeleton />
        ) : tokens.isError ? (
          <LoadError message="We couldn't load delivery links. Refresh to try again." />
        ) : tokens.data.length === 0 ? (
          <EmptyState
            icon={Link2}
            title="No delivery links yet"
            description="Open a project and generate its delivery link to send it to a client."
          />
        ) : (
          <ul className="divide-y">
            {tokens.data.map((t) => {
              const expired = t.status === "active" && t.expires_at !== null && new Date(t.expires_at).getTime() < Date.now();
              return (
                <li key={t.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1.5fr)_8rem_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{t.projects?.name ?? "Project"}</p>
                    <p className="font-mono text-xs text-muted-foreground">{t.projects?.reference}</p>
                  </div>
                  <div>
                    {t.status === "revoked" ? (
                      <Pill variant="neutral">Revoked</Pill>
                    ) : expired ? (
                      <Pill variant="warning">Expired</Pill>
                    ) : (
                      <Pill variant="success">Active</Pill>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Created {formatDateTime(t.created_at)}
                    <br />
                    {t.status === "revoked"
                      ? `Revoked ${formatDateTime(t.revoked_at)}`
                      : t.expires_at
                        ? `Expires ${formatDateTime(t.expires_at)}`
                        : "Never expires"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Opened {t.access_count} time{t.access_count === 1 ? "" : "s"}
                    <br />
                    {t.last_accessed_at ? `Last ${formatDateTime(t.last_accessed_at)}` : "Not opened yet"}
                  </p>
                  <Link
                    to="/admin/projects/$projectId"
                    params={{ projectId: t.project_id }}
                    search={{ tab: "link" }}
                    className="text-sm font-semibold text-primary hover:underline"
                  >
                    Manage link
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
