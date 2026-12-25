import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from },
}));

import { logAdminActivity } from "@/lib/admin-data";

describe("admin activity logging", () => {
  beforeEach(() => {
    mocks.from.mockReset().mockReturnValue({ insert: mocks.insert });
    mocks.insert.mockReset();
  });

  it("rejects when the database cannot record the activity", async () => {
    mocks.insert.mockResolvedValue({ error: { message: "database unavailable" } });
    const logError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(
      logAdminActivity("project-id", "project_updated", "Project details updated"),
    ).rejects.toThrow("Could not save the project activity entry.");

    expect(mocks.from).toHaveBeenCalledWith("project_activity");
    expect(logError).toHaveBeenCalledOnce();
    logError.mockRestore();
  });
});
