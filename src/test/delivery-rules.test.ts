import { describe, expect, it } from "vitest";
import { checkProviderTransaction, isProjectUnlocked, resolvePaymentAmount } from "@/lib/delivery-rules";

describe("unlocking project files", () => {
  it("stays locked while a balance is outstanding", () => {
    expect(isProjectUnlocked({ status: "ready", payment_required: true, outstanding_balance: 50000 })).toBe(false);
  });
  it("unlocks when the outstanding balance reaches zero", () => {
    expect(isProjectUnlocked({ status: "ready", payment_required: true, outstanding_balance: 0 })).toBe(true);
  });
  it("unlocks when the project does not require payment", () => {
    expect(isProjectUnlocked({ status: "ready", payment_required: false, outstanding_balance: 50000 })).toBe(true);
  });
  it("never unlocks a draft, even when fully paid", () => {
    expect(isProjectUnlocked({ status: "draft", payment_required: true, outstanding_balance: 0 })).toBe(false);
  });
});

describe("payment amount", () => {
  it("charges the full outstanding balance by default", () => {
    expect(resolvePaymentAmount({ outstanding: 150000, allowPartial: false, minPartial: null })).toEqual({
      ok: true,
      amount: 150000,
    });
  });
  it("ignores a smaller requested amount when partial payments are off", () => {
    expect(
      resolvePaymentAmount({ outstanding: 150000, allowPartial: false, minPartial: null, requested: 10 }),
    ).toEqual({ ok: true, amount: 150000 });
  });
  it("accepts a part payment when enabled, and enforces the minimum", () => {
    expect(
      resolvePaymentAmount({ outstanding: 150000, allowPartial: true, minPartial: 20000, requested: 50000 }),
    ).toEqual({ ok: true, amount: 50000 });
    expect(
      resolvePaymentAmount({ outstanding: 150000, allowPartial: true, minPartial: 20000, requested: 5000 }).ok,
    ).toBe(false);
  });
  it("never charges more than the outstanding balance", () => {
    expect(
      resolvePaymentAmount({ outstanding: 150000, allowPartial: true, minPartial: null, requested: 900000 }),
    ).toEqual({ ok: true, amount: 150000 });
  });
  it("refuses when nothing is owed", () => {
    expect(resolvePaymentAmount({ outstanding: 0, allowPartial: false, minPartial: null }).ok).toBe(false);
  });
});

describe("verifying a provider transaction", () => {
  const expected = { txRef: "RXD-1", amount: 150000, currency: "NGN" };
  it("accepts a successful transaction with matching reference, amount and currency", () => {
    expect(
      checkProviderTransaction(expected, { status: "successful", tx_ref: "RXD-1", amount: 150000, currency: "NGN" }),
    ).toEqual({ ok: true });
  });
  it("rejects a different reference", () => {
    expect(
      checkProviderTransaction(expected, { status: "successful", tx_ref: "OTHER", amount: 150000, currency: "NGN" }).ok,
    ).toBe(false);
  });
  it("rejects an underpayment", () => {
    expect(
      checkProviderTransaction(expected, { status: "successful", tx_ref: "RXD-1", amount: 1000, currency: "NGN" }).ok,
    ).toBe(false);
  });
  it("rejects the wrong currency", () => {
    expect(
      checkProviderTransaction(expected, { status: "successful", tx_ref: "RXD-1", amount: 150000, currency: "USD" }).ok,
    ).toBe(false);
  });
  it("treats a failed status as final and a pending one as not final", () => {
    expect(
      checkProviderTransaction(expected, { status: "failed", tx_ref: "RXD-1", amount: 150000, currency: "NGN" }),
    ).toMatchObject({ ok: false, final: true });
    expect(
      checkProviderTransaction(expected, { status: "pending", tx_ref: "RXD-1", amount: 150000, currency: "NGN" }),
    ).toMatchObject({ ok: false, final: false });
  });
});
