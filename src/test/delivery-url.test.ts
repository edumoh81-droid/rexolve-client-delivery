import { describe, expect, it } from "vitest";
import { createPublicDeliveryUrl, isValidPublicDeliveryOrigin } from "@/lib/delivery-url";

describe("createPublicDeliveryUrl", () => {
  it("uses the configured app origin instead of a preview origin", () => {
    expect(createPublicDeliveryUrl("private-token", "https://drop.example.com")).toBe(
      "https://drop.example.com/delivery/private-token",
    );
  });

  it("does not use an arbitrary browser or local origin", () => {
    expect(createPublicDeliveryUrl("private-token", "http://localhost:3000")).toBeNull();
  });

  it("rejects Lovable preview origins", () => {
    expect(
      createPublicDeliveryUrl("private-token", "https://preview.lovableproject.com"),
    ).toBeNull();
  });

  it("does not produce a URL when neither origin is available", () => {
    expect(createPublicDeliveryUrl("private-token")).toBeNull();
  });
});

describe("isValidPublicDeliveryOrigin", () => {
  it("accepts a valid production origin before a delivery token exists", () => {
    expect(isValidPublicDeliveryOrigin("https://drop.example.com")).toBe(true);
  });

  it("rejects origins that cannot be used for public links", () => {
    expect(isValidPublicDeliveryOrigin()).toBe(false);
    expect(isValidPublicDeliveryOrigin("http://localhost:3000")).toBe(false);
    expect(isValidPublicDeliveryOrigin("https://preview.lovableproject.com")).toBe(false);
    expect(isValidPublicDeliveryOrigin("https://drop.example.com/path")).toBe(false);
  });
});
