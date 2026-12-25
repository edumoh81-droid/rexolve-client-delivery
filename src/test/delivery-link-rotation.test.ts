import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  supabaseAdmin: {
    from: vi.fn(),
    rpc: vi.fn(),
  },
  projectMaybeSingle: vi.fn(),
  activeMaybeSingle: vi.fn(),
  decryptToken: vi.fn(() => "decrypted-test-token"),
  logActivity: vi.fn(),
}));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: mocks.supabaseAdmin,
}));

vi.mock("@/lib/certificates.server", () => ({
  ensureCertificate: vi.fn(),
}));

vi.mock("@/lib/delivery.server", () => ({
  decryptToken: mocks.decryptToken,
  encryptToken: vi.fn(() => "encrypted-test-token"),
  generateToken: vi.fn(() => "generated-test-token"),
  hashToken: vi.fn(() => "hashed-test-token"),
  logActivity: mocks.logActivity,
}));

import { createLink } from "@/lib/admin.server";

describe("delivery-link rotation", () => {
  beforeEach(() => {
    mocks.supabaseAdmin.from.mockReset().mockImplementation((table: string) => {
      if (table === "projects") {
        return {
          select: () => ({
            eq: () => ({ maybeSingle: mocks.projectMaybeSingle }),
          }),
        };
      }
      if (table === "delivery_tokens") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({ maybeSingle: mocks.activeMaybeSingle }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table access: ${table}`);
    });
    mocks.projectMaybeSingle
      .mockReset()
      .mockResolvedValue({ data: { id: "project-id" }, error: null });
    mocks.activeMaybeSingle.mockReset().mockResolvedValue({
      data: {
        id: "new-token-id",
        token_ciphertext: "encrypted-test-token",
        expires_at: null,
        created_at: "2026-12-25T00:00:00.000Z",
        access_count: 0,
        last_accessed_at: null,
      },
      error: null,
    });
    mocks.logActivity.mockReset().mockResolvedValue(undefined);
    mocks.supabaseAdmin.rpc.mockReset().mockResolvedValue({
      data: null,
      error: { message: "rotation failed" },
    });
  });

  it("does not issue a separate revocation when atomic rotation fails", async () => {
    await expect(createLink("project-id", 30)).rejects.toThrow(
      "Could not create the delivery link; no existing link was changed.",
    );

    expect(mocks.supabaseAdmin.rpc).toHaveBeenCalledWith(
      "rotate_delivery_link",
      expect.objectContaining({
        p_project_id: "project-id",
        p_token_hash: "hashed-test-token",
        p_token_ciphertext: "encrypted-test-token",
      }),
    );
    expect(mocks.supabaseAdmin.from).toHaveBeenCalledTimes(1);
  });

  it("returns the replacement link and reports activity-log failure separately", async () => {
    mocks.supabaseAdmin.rpc.mockResolvedValue({ data: 1, error: null });
    mocks.logActivity.mockRejectedValue(new Error("activity unavailable"));

    const result = await createLink("project-id", 30);

    expect(result.active?.token).toBe("decrypted-test-token");
    expect(result.activityWarning).toBe(
      "The new delivery link was created, but its activity entry could not be saved.",
    );
  });
});
