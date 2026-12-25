import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  supabaseAdmin: {
    from: vi.fn(),
    storage: { from: vi.fn() },
  },
  fileMaybeSingle: vi.fn(),
  insertDownload: vi.fn(),
  createSignedUrl: vi.fn(),
  resolveDelivery: vi.fn(),
  logActivity: vi.fn(),
}));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: mocks.supabaseAdmin,
}));

vi.mock("@/lib/delivery.server", () => ({
  logActivity: mocks.logActivity,
  resolveDelivery: mocks.resolveDelivery,
  toBrowserUrl: (url: string) => url,
}));

import { createDownload } from "@/lib/portal.server";

describe("public download activity logging", () => {
  beforeEach(() => {
    mocks.supabaseAdmin.from.mockReset().mockImplementation((table: string) => {
      if (table === "project_files") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({ maybeSingle: mocks.fileMaybeSingle }),
            }),
          }),
        };
      }
      if (table === "download_logs") return { insert: mocks.insertDownload };
      throw new Error(`Unexpected table access: ${table}`);
    });
    mocks.supabaseAdmin.storage.from
      .mockReset()
      .mockReturnValue({ createSignedUrl: mocks.createSignedUrl });
    mocks.fileMaybeSingle.mockReset().mockResolvedValue({
      data: { id: "file-id", name: "final.zip", storage_path: "project/files/final.zip" },
      error: null,
    });
    mocks.insertDownload.mockReset().mockResolvedValue({ error: null });
    mocks.createSignedUrl.mockReset().mockResolvedValue({
      data: { signedUrl: "https://storage.example/signed" },
      error: null,
    });
    mocks.resolveDelivery.mockReset().mockResolvedValue({
      ok: true,
      token: { id: "token-id" },
      project: { id: "project-id", reference: "RXD-1", status: "ready", delivered_at: null },
    });
    mocks.logActivity.mockReset().mockRejectedValue(new Error("activity unavailable"));
  });

  it("reports a recorded download but never returns a URL if project activity fails", async () => {
    const result = await createDownload({ token: "valid-token", fileId: "file-id" });

    expect(result).toEqual({
      ok: false,
      error:
        "The download was recorded, but project activity could not be saved. No download link was issued.",
    });
    expect(mocks.insertDownload).toHaveBeenCalledOnce();
    expect(mocks.supabaseAdmin.from).not.toHaveBeenCalledWith("projects");
  });
});
