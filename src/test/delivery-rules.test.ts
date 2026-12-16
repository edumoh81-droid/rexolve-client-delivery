import { describe, expect, it } from "vitest";
import { isProjectUnlocked } from "@/lib/delivery-rules";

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
