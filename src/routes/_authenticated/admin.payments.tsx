import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { z } from "zod";
import { TxStatusBadge } from "@/components/admin/badges";
import { RecheckButton } from "@/components/admin/HistoryPanel";
import { EmptyState, LoadError, PageHeader, Panel, RowsSkeleton } from "@/components/admin/page";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { paymentsQuery } from "@/lib/admin-data";
import { formatDateTime, formatMoney } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/payments")({
  validateSearch: z.object({ status: z.string().optional() }),
  head: () => ({ meta: [{ title: "Payments — Rexolve Drop" }] }),
  component: PaymentsPage,
});

function PaymentsPage() {
  const { status = "all" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const payments = useQuery(paymentsQuery);
  const rows = (payments.data ?? []).filter((p) => status === "all" || p.status === status);
  const confirmed = (payments.data ?? []).filter((p) => p.status === "successful");
  const total = confirmed.reduce((sum, p) => sum + Number(p.amount_received ?? p.amount), 0);

  return (
    <div>
      <PageHeader
        title="Payments"
        description={
          payments.data
            ? `${confirmed.length} confirmed online payment${confirmed.length === 1 ? "" : "s"} · ${formatMoney(total, confirmed[0]?.currency ?? "NGN")} received`
            : "Every payment attempt made from a client delivery page."
        }
        actions={
          <Select
            value={status}
            onValueChange={(v) => void navigate({ to: ".", search: v === "all" ? {} : { status: v }, replace: true })}
          >
            <SelectTrigger aria-label="Payment status" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All payments</SelectItem>
              <SelectItem value="successful">Confirmed</SelectItem>
              <SelectItem value="initiated">Started</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        }
      />
      <Panel>
        {payments.isPending ? (
          <RowsSkeleton />
        ) : payments.isError ? (
          <LoadError message="We couldn't load payments. Refresh to try again." />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title={status === "all" ? "No payments yet" : "No payments with this status"}
            description="Payments appear here the moment a client starts checkout, and are confirmed only after Flutterwave verifies them."
          />
        ) : (
          <ul className="divide-y">
            {rows.map((p) => (
              <li key={p.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_9rem_auto] lg:items-center">
                <div className="min-w-0">
                  <Link
                    to="/admin/projects/$projectId"
                    params={{ projectId: p.project_id }}
                    search={{ tab: "history" }}
                    className="block truncate text-sm font-semibold text-foreground hover:underline"
                  >
                    {p.projects?.name ?? "Project"}
                  </Link>
                  <p className="font-mono text-xs text-muted-foreground">{p.projects?.reference}</p>
                </div>
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs text-foreground">{p.tx_ref}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDateTime(p.created_at)}
                    {p.payment_method ? ` · ${p.payment_method}` : ""}
                    {p.failure_reason ? ` · ${p.failure_reason}` : ""}
                  </p>
                </div>
                <p className="text-sm font-semibold">{formatMoney(Number(p.amount_received ?? p.amount), p.currency)}</p>
                <div className="flex items-center gap-2 lg:justify-end">
                  <TxStatusBadge status={p.status} />
                  {p.status === "initiated" ? <RecheckButton paymentId={p.id} /> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
