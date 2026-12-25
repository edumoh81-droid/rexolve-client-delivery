import { describe, expect, it, vi } from "vitest";
import {
  listStorageObjects,
  removeStorageObjects,
  type StorageCleanupBucket,
} from "@/lib/storage-cleanup";

function bucketWith(
  list: StorageCleanupBucket["list"],
  remove: StorageCleanupBucket["remove"] = async () => ({ data: [], error: null }),
): StorageCleanupBucket {
  return { list, remove };
}

describe("private Storage cleanup", () => {
  it("lists every page and descends into nested folders", async () => {
    const firstPage: { id: string | null; name: string }[] = Array.from(
      { length: 999 },
      (_, i) => ({
        id: `file-${i}`,
        name: `file-${i}`,
      }),
    );
    firstPage.push({ id: null, name: "nested" });
    const list = vi.fn<StorageCleanupBucket["list"]>(async (path, { offset }) => {
      if (path === "project" && offset === 0) return { data: firstPage, error: null };
      if (path === "project" && offset === 1000)
        return { data: [{ id: "last", name: "last.bin" }], error: null };
      if (path === "project/nested")
        return { data: [{ id: "child", name: "child.bin" }], error: null };
      return { data: [], error: null };
    });

    const objects = await listStorageObjects(bucketWith(list), "project");

    expect(objects).toHaveLength(1001);
    expect(objects).toContain("project/last.bin");
    expect(objects).toContain("project/nested/child.bin");
    expect(list).toHaveBeenCalledWith("project", { limit: 1000, offset: 1000 });
  });

  it("reports Storage listing failures", async () => {
    const bucket = bucketWith(async () => ({
      data: null,
      error: { message: "permission denied" },
    }));

    await expect(listStorageObjects(bucket, "project")).rejects.toThrow(
      "Could not list Storage objects under project: permission denied",
    );
  });

  it("reports Storage removal failures instead of treating cleanup as successful", async () => {
    const bucket = bucketWith(
      async () => ({ data: [], error: null }),
      async () => ({ data: null, error: { message: "storage unavailable" } }),
    );

    await expect(removeStorageObjects(bucket, ["project/files/file.bin"])).rejects.toThrow(
      "Could not remove Storage objects (0 of 1 processed): storage unavailable",
    );
  });

  it("removes large object sets in bounded batches and reports partial cleanup", async () => {
    const remove = vi
      .fn<StorageCleanupBucket["remove"]>()
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "storage unavailable" } });
    const bucket = bucketWith(async () => ({ data: [], error: null }), remove);
    const paths = Array.from({ length: 101 }, (_, i) => `project/files/${i}`);

    await expect(removeStorageObjects(bucket, paths)).rejects.toThrow(
      "Could not remove Storage objects (100 of 101 processed): storage unavailable",
    );
    expect(remove.mock.calls.map(([batch]) => batch.length)).toEqual([100, 1]);
  });
});
