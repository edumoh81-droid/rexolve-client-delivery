const PAGE_SIZE = 1000;
const REMOVE_BATCH_SIZE = 100;

export type StorageCleanupBucket = {
  list: (
    path: string,
    options: { limit: number; offset: number },
  ) => Promise<{
    data: { name: string; id: string | null }[] | null;
    error: { message: string } | null;
  }>;
  remove: (paths: string[]) => Promise<{
    data: unknown[] | null;
    error: { message: string } | null;
  }>;
};

export async function listStorageObjects(
  bucket: StorageCleanupBucket,
  prefix: string,
): Promise<string[]> {
  const paths: string[] = [];

  async function listFolder(folder: string): Promise<void> {
    let offset = 0;
    for (;;) {
      const { data, error } = await bucket.list(folder, { limit: PAGE_SIZE, offset });
      if (error)
        throw new Error(`Could not list Storage objects under ${folder}: ${error.message}`);
      if (!data)
        throw new Error(`Could not list Storage objects under ${folder}: no data was returned`);

      for (const entry of data) {
        if (!entry.name || entry.name === "." || entry.name === ".." || entry.name.includes("/")) {
          throw new Error(`Storage returned an invalid entry under ${folder}`);
        }
        const path = `${folder}/${entry.name}`;
        if (entry.id === null) {
          await listFolder(path);
        } else {
          paths.push(path);
        }
      }

      if (data.length < PAGE_SIZE) return;
      offset += data.length;
    }
  }

  await listFolder(prefix);
  return paths;
}

export async function removeStorageObjects(
  bucket: StorageCleanupBucket,
  paths: string[],
): Promise<void> {
  for (let offset = 0; offset < paths.length; offset += REMOVE_BATCH_SIZE) {
    const batch = paths.slice(offset, offset + REMOVE_BATCH_SIZE);
    const { error } = await bucket.remove(batch);
    if (error) {
      throw new Error(
        `Could not remove Storage objects (${offset} of ${paths.length} processed): ${error.message}`,
      );
    }
  }
}
