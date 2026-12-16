import { useQuery } from "@tanstack/react-query";
import { Clock, Download } from "lucide-react";
import { EmptyState, Panel, PanelHeader, RowsSkeleton } from "@/components/admin/page";
import { activityQuery, projectDownloadsQuery } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";
import type { Project } from "@/lib/types";

export function HistoryPanel({ project }: { project: Project }) {
  const activity = useQuery(activityQuery(project.id));
  const downloads = useQuery(projectDownloadsQuery(project.id));

  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
      <Panel>
        <PanelHeader title="Timeline" description="Everything that has happened on this project." />
        {activity.isPending ? (
          <RowsSkeleton />
        ) : (activity.data ?? []).length === 0 ? (
          <EmptyState icon={Clock} title="No activity yet" description="Changes, link opens and downloads are recorded here." />
        ) : (
          <ol className="p-5">
            {(activity.data ?? []).map((a, i, all) => (
              <li key={a.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                <div className="flex flex-col items-center">
                  <span className="mt-1.5 size-2 rounded-full bg-primary" />
                  {i < all.length - 1 ? <span className="w-px flex-1 bg-border" /> : null}
                </div>
                <div className="pb-5">
                  <p className="text-sm text-foreground">{a.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(a.created_at)} ·{" "}
                    {a.actor === "client" ? "Client" : a.actor === "admin" ? "Administrator" : "System"}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Panel>
        <PanelHeader
          title="Downloads"
          description={project.delivered_at ? `First downloaded ${formatDateTime(project.delivered_at)}` : "Not downloaded yet"}
        />
        {downloads.isPending ? (
          <RowsSkeleton rows={3} />
        ) : (downloads.data ?? []).length === 0 ? (
          <EmptyState icon={Download} title="Nothing downloaded yet" description="Each client download is recorded with its date and file." />
        ) : (
          <ul className="divide-y">
            {(downloads.data ?? []).map((d) => (
              <li key={d.id} className="px-5 py-3">
                <p className="truncate text-sm font-medium">{d.file_name}</p>
                <p className="text-xs text-muted-foreground">{formatDateTime(d.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
