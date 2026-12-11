import type { ProviderTransaction } from "@/lib/delivery-rules";

const API = "https://api.flutterwave.com/v3";

export function flutterwaveStatus() {
  return {
    secretKey: Boolean(process.env["FLW_SECRET_KEY"]),
    webhookHash: Boolean(process.env["FLW_WEBHOOK_SECRET_HASH"]),
  };
}

function secretKey() {
  const key = process.env["FLW_SECRET_KEY"];
  if (!key) throw new Error("Flutterwave is not configured");
  return key;
}

export async function createCheckout(input: {
  txRef: string;
  amount: number;
  currency: string;
  redirectUrl: string;
  customer: { email: string; name: string };
  title: string;
  description: string;
}): Promise<string> {
  const response = await fetch(`${API}/payments`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secretKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      tx_ref: input.txRef,
      amount: input.amount,
      currency: input.currency,
      redirect_url: input.redirectUrl,
      customer: input.customer,
      customizations: { title: input.title, description: input.description },
    }),
  });
  const text = await response.text();
  if (!response.ok) {
    console.error(`Flutterwave checkout failed [${response.status}]: ${text}`);
    throw new Error("The payment provider could not start this payment.");
  }
  const body = JSON.parse(text) as { status?: string; data?: { link?: string } };
  const link = body.data?.link;
  if (body.status !== "success" || !link) {
    console.error(`Flutterwave checkout rejected: ${text}`);
    throw new Error("The payment provider could not start this payment.");
  }
  return link;
}

export type ProviderLookup =
  | { found: true; id: string; method: string | null; tx: ProviderTransaction }
  | { found: false };

/** Always asks Flutterwave directly by our own reference; nothing from the browser is trusted. */
export async function lookupTransaction(txRef: string): Promise<ProviderLookup> {
  const response = await fetch(`${API}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`, {
    headers: { Authorization: `Bearer ${secretKey()}` },
  });
  const text = await response.text();
  if (response.status === 404 || response.status === 400) return { found: false };
  if (!response.ok) {
    console.error(`Flutterwave verify failed [${response.status}]: ${text}`);
    throw new Error("Could not reach the payment provider.");
  }
  const body = JSON.parse(text) as {
    status?: string;
    data?: { id?: number | string; tx_ref?: string; amount?: number; currency?: string; status?: string; payment_type?: string };
  };
  const d = body.data;
  if (body.status !== "success" || !d || d.id === undefined || !d.tx_ref || d.amount === undefined || !d.currency || !d.status) {
    return { found: false };
  }
  return {
    found: true,
    id: String(d.id),
    method: d.payment_type ?? null,
    tx: { status: d.status, tx_ref: d.tx_ref, amount: Number(d.amount), currency: d.currency },
  };
}
