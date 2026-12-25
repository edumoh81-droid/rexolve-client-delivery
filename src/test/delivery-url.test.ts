import { describe, expect, it } from "vitest";
import { createPublicDeliveryUrl } from "@/lib/delivery-url";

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
