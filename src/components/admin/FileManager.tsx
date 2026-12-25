import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, FileArchive, Loader2, Trash2, XCircle } from "lucide-react";
import { DropZone } from "@/components/admin/DropZone";
import { toast } from "sonner";
import { EmptyState, LoadError, Panel, PanelHeader, RowsSkeleton } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { filesQuery, logAdminActivity } from "@/lib/admin-data";
import { fileTypeLabel, formatBytes } from "@/lib/format";
import { FILE_CATEGORIES, STORAGE_BUCKET, type FileCategory, type ProjectFile } from "@/lib/types";
import { removeStorageObjects } from "@/lib/storage-cleanup";
import { startDownload } from "@/lib/upload";
import { uploadDeliverable, type PickedItem, type UploadStage } from "@/lib/upload-items";

export type UploadItem = {
  id: string;
  name: string;
  percent: number;
  stage: UploadStage;
  state: "waiting" | "working" | "done" | "error";
  error?: string;
};

export function FileManager({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const files = useQuery(filesQuery(projectId));
  const [category, setCategory] = useState<FileCategory>("source");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);

  const patch = (id: string, change: Partial<UploadItem>) =>
    setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...change } : u)));

  async function handleItems(items: PickedItem[]) {
    setBusy(true);
    setUploads((list) => [
      ...list,
      ...items.map((i) => ({
        id: i.id,
        name: i.kind === "folder" ? `${i.name} (folder, ${i.files.length} files)` : i.name,
        percent: 0,
        stage: "uploading" as const,
        state: "waiting" as const,
      })),
    ]);
    let order = files.data?.length ?? 0;
    let stored = 0;
    for (const item of items) {
      patch(item.id, { state: "working" });
      try {
        const count = await uploadDeliverable(projectId, item, category, order, (percent, stage) =>
          patch(item.id, { percent, stage }),
        );
        order += count;
        stored += count;
        patch(item.id, { percent: 100, state: "done" });
      } catch (e) {
        patch(item.id, { state: "error", error: e instanceof Error ? e.message : "Upload failed." });
      }
    }
    setBusy(false);
    if (stored > 0) {
      try {
        await logAdminActivity(projectId, "files_uploaded", `${stored} file${stored === 1 ? "" : "s"} uploaded`);
      } catch {
        toast.error("Files were uploaded, but the activity history entry could not be recorded.");
      }
      await queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    }
  }

  async function update(file: ProjectFile, change: { category?: FileCategory; description?: string | null }) {
    const { error } = await supabase.from("project_files").update(change).eq("id", file.id);
    if (error) toast.error("We couldn't save that change.");
    await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "files"] });
  }

  async function remove(file: ProjectFile) {
    if (!window.confirm(`Delete "${file.name}"? Clients will no longer be able to download it.`)) return;
    const { data, error } = await supabase.from("project_files").delete().eq("id", file.id).select("id").maybeSingle();
    if (error) {
      toast.error("We couldn't delete that file.");
      return;
    }
    if (!data) {
      toast.error("The file was not deleted. It may no longer exist or your access may have changed.");
      return;
    }
    try {
      await removeStorageObjects(supabase.storage.from(STORAGE_BUCKET), [file.storage_path]);
    } catch {
      await queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
      toast.error("The file record was deleted, but its private Storage object could not be removed.");
      return;
    }
    let activityLogFailed = false;
    try {
      await logAdminActivity(projectId, "file_deleted", `Deleted ${file.name}`);
    } catch {
      activityLogFailed = true;
    }
    await queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    toast.success("File deleted");
    if (activityLogFailed) toast.error("File was deleted, but the activity history entry could not be recorded.");
  }

  async function download(file: ProjectFile) {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(file.storage_path, 120, { download: file.name });
    if (error || !data) {
      toast.error("We couldn't prepare that download.");
      return;
    }
    startDownload(data.signedUrl);
  }

  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader title="Upload deliverables" description="Stored privately. Clients download them from their private link." />
        <div className="space-y-4 p-5">
          <div className="space-y-1.5 sm:max-w-xs">
            <Label htmlFor="file-category">Add to group</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as FileCategory)}>
              <SelectTrigger id="file-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FILE_CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DropZone
            name="deliverables"
            title="Drop files or folders here"
            hint="Any file type, any number of files. A folder is packed into a single ZIP for the client."
            disabled={busy}
            onItems={(items) => void handleItems(items)}
          />
          {uploads.length > 0 ? <UploadList uploads={uploads} /> : null}
        </div>
      </Panel>

      {files.isPending ? (
        <Panel>
          <RowsSkeleton rows={3} />
        </Panel>
      ) : files.isError ? (
        <Panel>
          <LoadError message="We couldn't load this project's files." />
        </Panel>
      ) : files.data.length === 0 ? (
        <Panel>
          <EmptyState
            icon={FileArchive}
            title="No files uploaded yet"
            description="Upload the finished project, its documentation and anything else the client should receive."
          />
        </Panel>
      ) : (
        FILE_CATEGORIES.map((group) => {
          const items = files.data.filter((f) => f.category === group.value);
          if (items.length === 0) return null;
          return (
            <Panel key={group.value}>
              <PanelHeader title={group.label} description={group.hint} />
              <ul className="divide-y">
                {items.map((f) => (
                  <li key={f.id} className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_12rem_auto] lg:items-center">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{f.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {fileTypeLabel(f.name, f.mime_type)} · {formatBytes(f.size_bytes)}
                      </p>
                      <Input
                        aria-label={`Description for ${f.name}`}
                        className="mt-2 h-8 text-sm"
                        placeholder="Add a description"
                        defaultValue={f.description ?? ""}
                        maxLength={300}
                        onBlur={(e) => {
                          const next = e.target.value.trim() || null;
                          if (next !== f.description) void update(f, { description: next });
                        }}
                      />
                    </div>
                    <Select value={f.category} onValueChange={(v) => void update(f, { category: v as FileCategory })}>
                      <SelectTrigger aria-label={`Group for ${f.name}`} className="h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {FILE_CATEGORIES.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" aria-label={`Download ${f.name}`} onClick={() => void download(f)}>
                        <Download />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${f.name}`} onClick={() => void remove(f)}>
                        <Trash2 className="text-destructive" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          );
        })
      )}
    </div>
  );
}

export function UploadList({ uploads }: { uploads: UploadItem[] }) {
  return (
    <ul className="space-y-3" aria-label="Uploads">
      {uploads.map((u) => (
        <li key={u.id} className="rounded-lg border px-4 py-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <p className="truncate text-sm font-medium">{u.name}</p>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {u.state === "waiting" ? (
                "Waiting"
              ) : u.state === "working" ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" /> {u.stage === "packaging" ? "Packing" : "Uploading"} {u.percent}%
                </>
              ) : u.state === "done" ? (
                <>
                  <CheckCircle2 className="size-3.5 text-success" /> Uploaded
                </>
              ) : (
                <>
                  <XCircle className="size-3.5 text-destructive" /> Failed
                </>
              )}
            </span>
          </div>
          {u.state === "working" ? <Progress value={u.percent} className="mt-2 h-1.5" /> : null}
          {u.error ? <p className="mt-1 text-xs text-destructive">{u.error}</p> : null}
        </li>
      ))}
    </ul>
  );
}
