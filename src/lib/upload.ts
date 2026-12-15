import { supabase } from "@/integrations/supabase/client";
import { STORAGE_BUCKET } from "@/lib/types";

// The app sets no size or count limit of its own. Large files go up in resumable pieces so a
// dropped connection picks up where it stopped instead of starting again.
const RESUMABLE_FROM_BYTES = 50 * 1024 * 1024;

export function storagePath(projectId: string, folder: "files" | "previews", fileName: string) {
  const safe = fileName.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-120);
  return `${projectId}/${folder}/${crypto.randomUUID()}-${safe}`;
}

function friendly(message: string) {
  if (/maximum allowed size|too large|Payload/i.test(message)) {
    return "This file is larger than the storage can hold in one piece (5 GB per file).";
  }
  return message || "Upload failed.";
}

/** Uploads straight to private storage as the signed-in administrator, reporting progress. */
export async function uploadPrivateFile(
  path: string,
  file: Blob,
  contentType: string,
  onProgress: (percent: number) => void,
) {
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error("Your session has expired. Sign in again.");
  const base = (import.meta.env["VITE_SUPABASE_URL"] as string).replace(/\/+$/, "");
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string;
  const type = contentType || "application/octet-stream";

  if (file.size >= RESUMABLE_FROM_BYTES) {
    const tus = await import("tus-js-client");
    await new Promise<void>((resolve, reject) => {
      const upload = new tus.Upload(file, {
        endpoint: `${base}/storage/v1/upload/resumable`,
        retryDelays: [0, 3000, 5000, 10000, 20000],
        headers: { authorization: `Bearer ${accessToken}`, apikey: key, "x-upsert": "false" },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        metadata: { bucketName: STORAGE_BUCKET, objectName: path, contentType: type, cacheControl: "3600" },
        chunkSize: 6 * 1024 * 1024,
        onError: (error) => reject(new Error(friendly(error.message))),
        onProgress: (sent, total) => onProgress(total > 0 ? Math.round((sent / total) * 100) : 0),
        onSuccess: () => resolve(),
      });
      upload.start();
    });
    return;
  }

  const url = `${base}/storage/v1/object/${STORAGE_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.setRequestHeader("apikey", key);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("Content-Type", type);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = "";
      try {
        message = (JSON.parse(xhr.responseText) as { message?: string }).message ?? "";
      } catch {
        // keep the generic message
      }
      reject(new Error(friendly(message)));
    };
    xhr.onerror = () => reject(new Error("The upload was interrupted. Check your connection and try again."));
    xhr.send(file);
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Starts a browser download from a short-lived link without leaving the page. */
export function startDownload(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
