// The rules that decide what a client may download and what counts as a real payment.
// Pure functions: the server calls them with values read from the database, never from the browser.

export type UnlockInput = {
  status: "draft" | "ready" | "delivered" | "archived";
  payment_required: boolean;
  /** null only if the database could not compute it; treated as still owing. */
  outstanding_balance: number | null;
};

/** Files unlock only when the project is published and nothing is owed (or payment isn't required). */
export function isProjectUnlocked(p: UnlockInput): boolean {
  if (p.status === "draft" || p.status === "archived") return false;
  return !p.payment_required || (p.outstanding_balance !== null && p.outstanding_balance <= 0);
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export type AmountResult = { ok: true; amount: number } | { ok: false; error: string };

/** Full payment by default; a smaller amount only when the project allows partial payments. */
export function resolvePaymentAmount(input: {
  outstanding: number;
  allowPartial: boolean;
  minPartial: number | null;
  requested?: number | undefined;
}): AmountResult {
  const outstanding = round2(input.outstanding);
  if (outstanding <= 0) return { ok: false, error: "There is no outstanding balance on this project." };
  if (input.requested === undefined || !input.allowPartial) return { ok: true, amount: outstanding };
  const requested = round2(input.requested);
  if (!Number.isFinite(requested) || requested <= 0) return { ok: false, error: "Enter a valid amount." };
  if (requested >= outstanding) return { ok: true, amount: outstanding };
  const min = input.minPartial ?? 0;
  if (requested < min) return { ok: false, error: `The minimum part payment is ${min.toFixed(2)}.` };
  return { ok: true, amount: requested };
}

export type ProviderTransaction = {
  status: string;
  tx_ref: string;
  amount: number;
  currency: string;
};

export type TransactionCheck =
  | { ok: true }
  | { ok: false; final: boolean; reason: string };

/**
 * A provider transaction only counts when its reference, currency, amount and status all match
 * what we asked for. `final` says whether the attempt is over (failed) or may still complete.
 */
export function checkProviderTransaction(
  expected: { txRef: string; amount: number; currency: string },
  tx: ProviderTransaction,
): TransactionCheck {
  if (tx.tx_ref !== expected.txRef) return { ok: false, final: false, reason: "Reference does not match" };
  const status = tx.status.toLowerCase();
  if (status === "failed" || status === "cancelled") {
    return { ok: false, final: true, reason: "The payment was not completed" };
  }
  if (status !== "successful") return { ok: false, final: false, reason: "Payment is still pending" };
  if (tx.currency.toUpperCase() !== expected.currency.toUpperCase()) {
    return { ok: false, final: true, reason: "Paid in the wrong currency" };
  }
  if (round2(tx.amount) < round2(expected.amount)) {
    return { ok: false, final: true, reason: "Amount paid is less than the amount requested" };
  }
  return { ok: true };
}
