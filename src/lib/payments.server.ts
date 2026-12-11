import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { checkProviderTransaction } from "@/lib/delivery-rules";
import { logActivity } from "@/lib/delivery.server";
import { flutterwaveStatus, lookupTransaction } from "@/lib/flutterwave.server";

export type SettleResult = {
  status: "successful" | "failed" | "cancelled" | "pending" | "unknown";
  projectId: string | null;
};

/**
 * The single place a payment becomes "confirmed". Used by the webhook, the client's return from
 * checkout and the admin re-check, so all three agree and a payment is only ever counted once
 * (the database function refuses to confirm the same reference twice).
 */
export async function settlePayment(txRef: string, opts: { cancelledHint?: boolean } = {}): Promise<SettleResult> {
  const { data: payment, error } = await supabaseAdmin.from("payments").select("*").eq("tx_ref", txRef).maybeSingle();
  if (error) throw new Error("Could not load the payment");
  if (!payment) return { status: "unknown", projectId: null };
  if (payment.status !== "initiated") return { status: payment.status, projectId: payment.project_id };
  if (!flutterwaveStatus().secretKey) return { status: "pending", projectId: payment.project_id };

  const lookup = await lookupTransaction(txRef);
  if (!lookup.found) {
    if (opts.cancelledHint) {
      await supabaseAdmin
        .from("payments")
        .update({ status: "cancelled", failure_reason: "Cancelled before paying", updated_at: new Date().toISOString() })
        .eq("id", payment.id)
        .eq("status", "initiated");
      return { status: "cancelled", projectId: payment.project_id };
    }
    return { status: "pending", projectId: payment.project_id };
  }

  const check = checkProviderTransaction(
    { txRef: payment.tx_ref, amount: Number(payment.amount), currency: payment.currency },
    lookup.tx,
  );
  if (check.ok) {
    const { data, error: rpcError } = await supabaseAdmin.rpc("confirm_payment", {
      _tx_ref: payment.tx_ref,
      _flw_transaction_id: lookup.id,
      _amount: lookup.tx.amount,
      _method: lookup.method ?? "",
    });
    if (rpcError) {
      console.error("confirm_payment failed", rpcError.message);
      throw new Error("Could not record the payment");
    }
    const result = (data as { result?: string } | null)?.result;
    if (result === "confirmed" || result === "duplicate") {
      return { status: "successful", projectId: payment.project_id };
    }
    return { status: "unknown", projectId: payment.project_id };
  }
  if (check.final) {
    const { data: updated } = await supabaseAdmin
      .from("payments")
      .update({
        status: "failed",
        failure_reason: check.reason,
        flw_transaction_id: null,
        payment_method: lookup.method,
        updated_at: new Date().toISOString(),
      })
      .eq("id", payment.id)
      .eq("status", "initiated")
      .select("id");
    if (updated && updated.length > 0) {
      await logActivity({
        project_id: payment.project_id,
        type: "payment_failed",
        actor: "system",
        message: `Payment failed: ${check.reason}`,
        metadata: { tx_ref: payment.tx_ref },
      });
    }
    return { status: "failed", projectId: payment.project_id };
  }
  return { status: "pending", projectId: payment.project_id };
}
