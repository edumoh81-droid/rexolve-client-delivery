import { describe, expect, it } from "vitest";
import { isDeliveryExpired, isProjectUnlocked } from "@/lib/delivery-rules";

describe("when clients can download", () => {
  it("opens once the project is marked ready", () => {
    expect(isProjectUnlocked({ status: "ready" })).toBe(true);
  });
  it("stays open after delivery", () => {
    expect(isProjectUnlocked({ status: "delivered" })).toBe(true);
  });
  it("is closed while the project is a draft", () => {
    expect(isProjectUnlocked({ status: "draft" })).toBe(false);
  });
  it("is closed once the project is archived", () => {
    expect(isProjectUnlocked({ status: "archived" })).toBe(false);
  });
});

describe("delivery link expiration", () => {
  const now = Date.parse("2026-01-01T00:00:00.000Z");

  it("does not expire links with no expiry", () => {
    expect(isDeliveryExpired(null, now)).toBe(false);
  });

  it("expires a link at its expiry instant", () => {
    expect(isDeliveryExpired("2026-01-01T00:00:00.000Z", now)).toBe(true);
    expect(isDeliveryExpired("2025-12-31T23:59:59.999Z", now)).toBe(true);
  });

  it("keeps a link active before its expiry", () => {
    expect(isDeliveryExpired("2026-01-01T00:00:00.001Z", now)).toBe(false);
  });
});
