import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { format, startOfMonth, subMonths } from "date-fns";
import { Activity as ActivityIcon, CreditCard, PlusCircle } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { TxStatusBadge } from "@/components/admin/badges";
import { EmptyState, LoadError, PageHeader, Panel, PanelHeader, RowsSkeleton } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { paymentsQuery, projectsQuery, recentActivityQuery } from "@/lib/admin-data";
import { formatDateTime, formatMoney } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => ({ meta: [{ title: "Overview — Rexolve Drop" }] }),
  component: OverviewPage,
});

const chartConfig = { amount: { label: "Confirmed", color: "var(--chart-1)" } } satisfies ChartConfig;

function OverviewPage() {
  const projects = useQuery(projectsQuery);
  const payments = useQuery(paymentsQuery);
  const activity = useQuery(recentActivityQuery);

  const list = projects.data ?? [];
  const currency = list[0]?.currency ?? "NGN";
  const live = list.filter((p) => p.status !== "draft" && p.status !== "archived");
  const stats = [
    { label: "Total projects", value: String(list.length) },
    {
      label: "Awaiting payment",
      value: String(live.filter((p) => p.payment_required && Number(p.outstanding_balance ?? 0) > 0).length),
    },
    { label: "Fully paid", value: String(list.filter((p) => p.payment_status === "paid").length) },
    { label: "Delivered", value: String(list.filter((p) => p.status === "delivered").length) },
    {
      label: "Payments received",
      value: formatMoney(
        list.reduce((sum, p) => sum + Number(p.amount_paid_offline) + Number(p.amount_paid_online), 0),
        currency,
      ),
      wide: true,
    },
  ];

  const months = Array.from({ length: 6 }, (_, i) => startOfMonth(subMonths(new Date(), 5 - i)));
  const confirmed = (payments.data ?? []).filter((p) => p.status === "successful");
  const chartData = months.map((m) => ({
    month: format(m, "MMM"),
    amount: confirmed
      .filter((p) => format(new Date(p.verified_at ?? p.created_at), "yyyy-MM") === format(m, "yyyy-MM"))
      .reduce((sum, p) => sum + Number(p.amount_received ?? p.amount), 0),
  }));
  const statusCounts = (["draft", "ready", "delivered", "archived"] as const).map((s) => ({
    status: s,
    count: list.filter((p) => p.status === s).length,
  }));
  const labels = { draft: "Drafts", ready: "Ready for client", delivered: "Delivered", archived: "Archived" };

  return (
    <div>
      <PageHeader
        title="Overview"
        description="Where every delivery and payment stands right now."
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {stats.map((s) => (
          <Panel key={s.label} className={s.wide ? "col-span-2 p-4" : "p-4"}>
            <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
            {projects.isPending ? (
              <Skeleton className="mt-2 h-7 w-16" />
            ) : (
              <p className="mt-1.5 truncate text-2xl font-semibold text-foreground" style={{ fontFamily: "var(--font-display)" }}>
                {s.value}
              </p>
            )}
          </Panel>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader title="Online payments confirmed" description="Verified Flutterwave payments, last six months" />
          <div className="p-5">
            {payments.isPending ? (
              <Skeleton className="h-56 w-full" />
            ) : (
              <ChartContainer config={chartConfig} className="h-56 w-full">
                <BarChart data={chartData} margin={{ left: 4, right: 4 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={56}
                    tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="amount" fill="var(--color-amount)" radius={4} />
                </BarChart>
              </ChartContainer>
            )}
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Projects by stage" />
          <ul className="space-y-4 p-5">
            {statusCounts.map((s) => (
              <li key={s.status}>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{labels[s.status]}</span>
                  <span className="font-semibold text-foreground">{s.count}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${list.length ? (s.count / list.length) * 100 : 0}%` }}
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
            title="Recent payment activity"
            action={
              <Link to="/admin/payments" className="text-xs font-semibold text-primary hover:underline">
                View all
              </Link>
            }
          />
          {payments.isPending ? (
            <RowsSkeleton rows={4} />
          ) : (payments.data ?? []).length === 0 ? (
            <EmptyState icon={CreditCard} title="No payments yet" description="Client payments appear here as soon as they start." />
          ) : (
            <ul className="divide-y">
              {(payments.data ?? []).slice(0, 6).map((p) => (
                <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{p.projects?.name ?? "Project"}</p>
                    <p className="truncate text-xs text-muted-foreground">{formatDateTime(p.created_at)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-sm font-semibold">{formatMoney(Number(p.amount), p.currency)}</span>
                    <TxStatusBadge status={p.status} />
                  </div>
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
