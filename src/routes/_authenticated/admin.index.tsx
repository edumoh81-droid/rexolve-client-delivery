import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { format, startOfMonth, subMonths } from "date-fns";
import { Activity as ActivityIcon, Download, PlusCircle } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { EmptyState, LoadError, PageHeader, Panel, PanelHeader, RowsSkeleton } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminSignIn } from "@/components/admin/AdminSignIn";
import { downloadsQuery, projectsQuery, recentActivityQuery } from "@/lib/admin-data";
import { formatDateTime } from "@/lib/format";
import { Route as AuthenticatedRoute } from "./route";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({ meta: [{ title: "Overview — Rexolve Drop" }] }),
  component: OverviewPage,
});

const chartConfig = { count: { label: "Downloads", color: "var(--chart-1)" } } satisfies ChartConfig;

function OverviewPage() {
  const { admin } = AuthenticatedRoute.useRouteContext();
  if (!admin) return <AdminSignIn />;
  return <AdminOverview />;
}

function AdminOverview() {
  const projects = useQuery(projectsQuery);
  const downloads = useQuery(downloadsQuery);
  const activity = useQuery(recentActivityQuery);

  const list = projects.data ?? [];
  const count = (status: string) => list.filter((p) => p.status === status).length;
  const stats = [
    { label: "Total projects", value: list.length },
    { label: "Drafts", value: count("draft") },
    { label: "Ready for client", value: count("ready") },
    { label: "Delivered", value: count("delivered") },
  ];

  const months = Array.from({ length: 6 }, (_, i) => startOfMonth(subMonths(new Date(), 5 - i)));
  const chartData = months.map((m) => ({
    month: format(m, "MMM"),
    count: (downloads.data ?? []).filter((d) => format(new Date(d.created_at), "yyyy-MM") === format(m, "yyyy-MM")).length,
  }));
  const stages = [
    ["draft", "Drafts"],
    ["ready", "Ready for client"],
    ["delivered", "Delivered"],
    ["archived", "Archived"],
  ] as const;

  return (
    <div>
      <PageHeader
        title="Overview"
        description="Where every delivery stands right now."
        actions={
          <Button asChild>
            <Link to="/admin/projects/new">
              <PlusCircle />
              Create project
            </Link>
          </Button>
        }
      />

      {projects.isError ? <LoadError message="We couldn't load your projects. Refresh to try again." /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Panel key={s.label} className="p-4">
            <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
            {projects.isPending ? (
              <Skeleton className="mt-2 h-7 w-16" />
            ) : (
              <p className="mt-1.5 text-2xl font-semibold text-foreground" style={{ fontFamily: "var(--font-display)" }}>
                {s.value}
              </p>
            )}
          </Panel>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader title="Client downloads" description="Files downloaded by clients, last six months" />
          <div className="p-5">
            {downloads.isPending ? (
              <Skeleton className="h-56 w-full" />
            ) : (
              <ChartContainer config={chartConfig} className="h-56 w-full">
                <BarChart data={chartData} margin={{ left: 4, right: 4 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} width={32} allowDecimals={false} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="count" fill="var(--color-count)" radius={4} />
                </BarChart>
              </ChartContainer>
            )}
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Projects by stage" />
          <ul className="space-y-4 p-5">
            {stages.map(([status, label]) => (
              <li key={status}>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-semibold text-foreground">{count(status)}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${list.length ? (count(status) / list.length) * 100 : 0}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Recent downloads"
            action={
              <Link to="/admin/downloads" className="text-xs font-semibold text-primary hover:underline">
                View all
              </Link>
            }
          />
          {downloads.isPending ? (
            <RowsSkeleton rows={4} />
          ) : (downloads.data ?? []).length === 0 ? (
            <EmptyState icon={Download} title="No downloads yet" description="Client downloads appear here as they happen." />
          ) : (
            <ul className="divide-y">
              {(downloads.data ?? []).slice(0, 6).map((d) => (
                <li key={d.id} className="px-5 py-3">
                  <p className="truncate text-sm font-medium text-foreground">{d.file_name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {d.projects?.name ?? "Project"} · {formatDateTime(d.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <PanelHeader title="Recent project activity" />
          {activity.isPending ? (
            <RowsSkeleton rows={4} />
          ) : (activity.data ?? []).length === 0 ? (
            <EmptyState
              icon={ActivityIcon}
              title="Nothing has happened yet"
              description="Create your first project to start the activity trail."
            />
          ) : (
            <ul className="divide-y">
              {(activity.data ?? []).map((a) => (
                <li key={a.id} className="px-5 py-3">
                  <p className="text-sm text-foreground">{a.message}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {a.projects?.name ?? "Project"} · {formatDateTime(a.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
