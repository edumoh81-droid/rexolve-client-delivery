import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Clock, CreditCard, Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { TxStatusBadge } from "@/components/admin/badges";
import { EmptyState, Panel, PanelHeader, RowsSkeleton } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { recheckPayment } from "@/lib/admin.functions";
import { activityQuery, projectDownloadsQuery, projectPaymentsQuery } from "@/lib/admin-data";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { Project } from "@/lib/types";

export function RecheckButton({ paymentId }: { paymentId: string }) {
  const queryClient = useQueryClient();
  const recheck = useServerFn(recheckPayment);
  const mutation = useMutation({
    mutationFn: () => recheck({ data: { paymentId } }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries();
      if (result.status === "successful") toast.success("Payment confirmed with Flutterwave");
      else if (result.status === "failed" || result.status === "cancelled") toast.info("Flutterwave reports this payment did not complete");
      else toast.info("Flutterwave has no completed payment for this reference yet");
    },
    onError: () => toast.error("We couldn't reach Flutterwave. Try again shortly."),
  });
  return (
    <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
      <RefreshCw className={mutation.isPending ? "animate-spin" : ""} />
      Re-check
    </Button>
  );
}

export function HistoryPanel({ project }: { project: Project }) {
  const activity = useQuery(activityQuery(project.id));
  const payments = useQuery(projectPaymentsQuery(project.id));
  const downloads = useQuery(projectDownloadsQuery(project.id));

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel className="lg:row-span-2">
        <PanelHeader title="Timeline" description="Everything that has happened on this project." />
        {activity.isPending ? (
          <RowsSkeleton />
        ) : (activity.data ?? []).length === 0 ? (
          <EmptyState icon={Clock} title="No activity yet" description="Changes, payments and downloads are recorded here." />
        ) : (
          <ol className="space-y-0 p-5">
            {(activity.data ?? []).map((a, i, all) => (
              <li key={a.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                <div className="flex flex-col items-center">
                  <span className="mt-1.5 size-2 rounded-full bg-primary" />
                  {i < all.length - 1 ? <span className="w-px flex-1 bg-border" /> : null}
                </div>
                <div className="pb-5">
                  <p className="text-sm text-foreground">{a.message}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(a.created_at)} · {a.actor === "client" ? "Client" : a.actor === "admin" ? "Administrator" : "System"}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Panel>
        <PanelHeader
          title="Payments"
          description={`Paid ${formatMoney(Number(project.amount_paid_offline) + Number(project.amount_paid_online), project.currency)} of ${formatMoney(Number(project.total_price), project.currency)} · ${formatMoney(Number(project.outstanding_balance ?? 0), project.currency)} remaining`}
        />
        {payments.isPending ? (
          <RowsSkeleton rows={3} />
        ) : (payments.data ?? []).length === 0 ? (
          <EmptyState icon={CreditCard} title="No online payments" description="Payment attempts made from the client page are listed here." />
        ) : (
          <ul className="divide-y">
            {(payments.data ?? []).map((p) => (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{formatMoney(Number(p.amount), p.currency)}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">{p.tx_ref}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(p.created_at)}
                    {p.failure_reason ? ` · ${p.failure_reason}` : ""}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <TxStatusBadge status={p.status} />
                  {p.status === "initiated" ? <RecheckButton paymentId={p.id} /> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel>
        <PanelHeader
          title="Downloads"
          description={project.unlocked_at ? `Unlocked ${formatDateTime(project.unlocked_at)}` : "Files are still locked"}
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
