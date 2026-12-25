import { Zip, ZipPassThrough } from "fflate";
import { supabase } from "@/integrations/supabase/client";
import { STORAGE_BUCKET, type FileCategory } from "@/lib/types";
import { storagePath, uploadPrivateFile } from "@/lib/upload";
import { removeStorageObjects } from "@/lib/storage-cleanup";

type FolderFile = { path: string; file: File };
export type PickedItem =
  | { id: string; kind: "file"; name: string; size: number; file: File }
  | { id: string; kind: "folder"; name: string; size: number; files: FolderFile[] };

function fileItem(file: File): PickedItem {
  return { id: crypto.randomUUID(), kind: "file", name: file.name, size: file.size, file };
}

function folderItem(name: string, files: FolderFile[]): PickedItem {
  return { id: crypto.randomUUID(), kind: "folder", name, size: files.reduce((n, f) => n + f.file.size, 0), files };
}

/** From a file picker. A folder picker gives each file its path inside the chosen folder. */
export function itemsFromFiles(files: File[]): PickedItem[] {
  const items: PickedItem[] = [];
  const folders = new Map<string, FolderFile[]>();
  for (const file of files) {
    const rel = file.webkitRelativePath;
    const top = rel.includes("/") ? rel.split("/")[0] : undefined;
    if (!top) {
      items.push(fileItem(file));
      continue;
    }
    const list = folders.get(top) ?? [];
    list.push({ path: rel, file });
    folders.set(top, list);
  }
  for (const [name, list] of folders) items.push(folderItem(name, list));
  return items;
}

/** Must be called inside the drop event: the browser forgets dropped entries afterwards. */
export function entriesFromDrop(dt: DataTransfer): FileSystemEntry[] {
  const entries: FileSystemEntry[] = [];
  for (const item of Array.from(dt.items)) {
    const entry = item.kind === "file" ? item.webkitGetAsEntry() : null;
    if (entry) entries.push(entry);
  }
  return entries;
}

function readFile(entry: FileSystemFileEntry) {
  return new Promise<File>((resolve, reject) => entry.file(resolve, reject));
}

async function readDirectory(dir: FileSystemDirectoryEntry) {
  const reader = dir.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) return all;
    all.push(...batch);
  }
}

async function walk(dir: FileSystemDirectoryEntry, prefix: string, out: FolderFile[]) {
  for (const entry of await readDirectory(dir)) {
    if (entry.isDirectory) await walk(entry as FileSystemDirectoryEntry, `${prefix}${entry.name}/`, out);
    else out.push({ path: prefix + entry.name, file: await readFile(entry as FileSystemFileEntry) });
  }
}

export async function itemsFromEntries(entries: FileSystemEntry[]): Promise<PickedItem[]> {
  const items: PickedItem[] = [];
  for (const entry of entries) {
    if (entry.isDirectory) {
      const files: FolderFile[] = [];
      await walk(entry as FileSystemDirectoryEntry, `${entry.name}/`, files);
      items.push(folderItem(entry.name, files));
    } else {
      items.push(fileItem(await readFile(entry as FileSystemFileEntry)));
    }
  }
  return items;
}

// The ZIP format used here holds up to 4 GB and 65,535 files. Bigger folders are uploaded file by
// file instead, each keeping its path as its name.
const ZIP_MAX_BYTES = 3.5 * 1024 * 1024 * 1024;
const ZIP_MAX_FILES = 60_000;
const COLLAPSE_BYTES = 64 * 1024 * 1024;

/** Packs a folder into one ZIP without holding it all in memory (no compression: fast, and source archives rarely shrink much). */
export async function zipFolder(files: FolderFile[], onPercent: (percent: number) => void): Promise<Blob> {
  const total = files.reduce((n, f) => n + f.file.size, 0);
  let parts: BlobPart[] = [];
  let loose = 0;
  let failure: Error | null = null;
  const zip = new Zip((error, chunk) => {
    if (error) {
      failure = error;
      return;
    }
    parts.push(chunk as unknown as BlobPart);
    loose += chunk.length;
    if (loose > COLLAPSE_BYTES) {
      parts = [new Blob(parts)];
      loose = 0;
    }
  });
  let read = 0;
  for (const f of files) {
    const entry = new ZipPassThrough(f.path);
    zip.add(entry);
    const reader = f.file.stream().getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      entry.push(value, false);
      read += value.length;
      onPercent(total > 0 ? Math.round((read / total) * 100) : 100);
      if (failure) throw failure;
    }
    entry.push(new Uint8Array(0), true);
  }
  zip.end();
  if (failure) throw failure;
  return new Blob(parts, { type: "application/zip" });
}

async function saveDeliverable(input: {
  projectId: string;
  blob: Blob;
  name: string;
  mime: string;
  category: FileCategory;
  sortOrder: number;
  onPercent: (percent: number) => void;
}) {
  const path = storagePath(input.projectId, "files", input.name);
  await uploadPrivateFile(path, input.blob, input.mime, input.onPercent);
  const { error } = await supabase.from("project_files").insert({
    project_id: input.projectId,
    category: input.category,
    name: input.name,
    storage_path: path,
    size_bytes: input.blob.size,
    mime_type: input.mime || null,
    sort_order: input.sortOrder,
  });
  if (error) {
    try {
      await removeStorageObjects(supabase.storage.from(STORAGE_BUCKET), [path]);
    } catch (cleanupError) {
      const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : "Storage cleanup failed.";
      console.error("deliverable upload compensation failed", { databaseError: error.message, cleanupError });
      throw new Error(`The file record could not be saved, and its uploaded Storage object could not be removed. ${cleanupMessage}`);
    }
    throw new Error(error.message);
  }
}

export type UploadStage = "packaging" | "uploading";

/** Uploads one picked file or folder as a deliverable. Returns how many files were stored. */
export async function uploadDeliverable(
  projectId: string,
  item: PickedItem,
  category: FileCategory,
  sortOrder: number,
  onProgress: (percent: number, stage: UploadStage) => void,
): Promise<number> {
  if (item.kind === "file") {
    await saveDeliverable({
      projectId,
      blob: item.file,
      name: item.name,
      mime: item.file.type,
      category,
      sortOrder,
      onPercent: (p) => onProgress(p, "uploading"),
    });
    return 1;
  }
  if (item.files.length === 0) throw new Error("This folder is empty.");
  if (item.size <= ZIP_MAX_BYTES && item.files.length <= ZIP_MAX_FILES) {
    const blob = await zipFolder(item.files, (p) => onProgress(p, "packaging"));
    await saveDeliverable({
      projectId,
      blob,
      name: `${item.name}.zip`,
      mime: "application/zip",
      category,
      sortOrder,
      onPercent: (p) => onProgress(p, "uploading"),
    });
    return 1;
  }
  let sent = 0;
  for (const [i, f] of item.files.entries()) {
    await saveDeliverable({
      projectId,
      blob: f.file,
      name: f.path,
      mime: f.file.type,
      category,
      sortOrder: sortOrder + i,
      onPercent: (p) =>
        onProgress(item.size > 0 ? Math.round(((sent + (f.file.size * p) / 100) / item.size) * 100) : 100, "uploading"),
    });
    sent += f.file.size;
  }
  return item.files.length;
}

/** Flattens picked items (folders included) into the images and videos they contain. */
export function previewFilesFrom(items: PickedItem[]): File[] {
  return items.flatMap((item) => (item.kind === "file" ? [item.file] : item.files.map((f) => f.file)));
}

export async function uploadPreview(projectId: string, file: File, sortOrder: number, onPercent: (percent: number) => void) {
  const isVideo = file.type === "video/mp4" || file.type === "video/webm";
  if (!file.type.startsWith("image/") && !isVideo) throw new Error("Use an image, or an MP4 or WebM video.");
  const path = storagePath(projectId, "previews", file.name);
  await uploadPrivateFile(path, file, file.type, onPercent);
  const { error } = await supabase.from("project_previews").insert({
    project_id: projectId,
    kind: isVideo ? "video" : "screenshot",
    storage_path: path,
    sort_order: sortOrder,
  });
  if (error) {
    try {
      await removeStorageObjects(supabase.storage.from(STORAGE_BUCKET), [path]);
    } catch (cleanupError) {
      const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : "Storage cleanup failed.";
      console.error("preview upload compensation failed", { databaseError: error.message, cleanupError });
      throw new Error(`The preview record could not be saved, and its uploaded Storage object could not be removed. ${cleanupMessage}`);
    }
    throw new Error(error.message);
  }
}
