import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, FileArchive, Loader2, Trash2, UploadCloud, XCircle } from "lucide-react";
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
import { startDownload, storagePath, uploadPrivateFile, uploadProblem } from "@/lib/upload";

type UploadItem = { id: string; name: string; size: number; percent: number; state: "uploading" | "done" | "error"; error?: string };

export function FileManager({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const files = useQuery(filesQuery(projectId));
  const inputRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<FileCategory>("source");
  const [description, setDescription] = useState("");
  const [uploads, setUploads] = useState<UploadItem[]>([]);

  const patch = (id: string, change: Partial<UploadItem>) =>
    setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...change } : u)));

  async function handleFiles(selected: FileList | null) {
    if (!selected || selected.length === 0) return;
    const chosen = Array.from(selected);
    const baseOrder = files.data?.length ?? 0;
    let uploaded = 0;
    for (const [index, file] of chosen.entries()) {
      const id = crypto.randomUUID();
      const problem = uploadProblem(file);
      if (problem) {
        setUploads((list) => [...list, { id, name: file.name, size: file.size, percent: 0, state: "error", error: problem }]);
        continue;
      }
      setUploads((list) => [...list, { id, name: file.name, size: file.size, percent: 0, state: "uploading" }]);
      const path = storagePath(projectId, "files", file.name);
      try {
        await uploadPrivateFile(path, file, (percent) => patch(id, { percent }));
        const { error } = await supabase.from("project_files").insert({
          project_id: projectId,
          category,
          name: file.name,
          description: description.trim() || null,
          storage_path: path,
          size_bytes: file.size,
          mime_type: file.type || null,
          sort_order: baseOrder + index,
        });
        if (error) {
          await supabase.storage.from(STORAGE_BUCKET).remove([path]);
          throw new Error(error.message);
        }
        uploaded++;
        patch(id, { percent: 100, state: "done" });
      } catch (e) {
        patch(id, { state: "error", error: e instanceof Error ? e.message : "Upload failed." });
      }
    }
    if (inputRef.current) inputRef.current.value = "";
    if (uploaded > 0) {
      setDescription("");
      await logAdminActivity(projectId, "files_uploaded", `${uploaded} file${uploaded === 1 ? "" : "s"} uploaded`);
      await queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    }
  }

  async function update(file: ProjectFile, change: { category?: FileCategory; description?: string | null }) {
    const { error } = await supabase.from("project_files").update(change).eq("id", file.id);
    if (error) return toast.error("We couldn't save that change.");
    await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "files"] });
  }

  async function remove(file: ProjectFile) {
    if (!window.confirm(`Delete "${file.name}"? Clients will no longer be able to download it.`)) return;
    const { error } = await supabase.from("project_files").delete().eq("id", file.id);
    if (error) return toast.error("We couldn't delete that file.");
    await supabase.storage.from(STORAGE_BUCKET).remove([file.storage_path]);
    await logAdminActivity(projectId, "file_deleted", `Deleted ${file.name}`);
    await queryClient.invalidateQueries({ queryKey: ["projects", projectId] });
    toast.success("File deleted");
  }

  async function download(file: ProjectFile) {
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(file.storage_path, 120, { download: file.name });
    if (error || !data) return toast.error("We couldn't prepare that download.");
    startDownload(data.signedUrl);
  }

  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader title="Upload deliverables" description="Stored privately. Clients can only download after the project is unlocked." />
        <div className="grid gap-4 p-5 sm:grid-cols-[13rem_minmax(0,1fr)]">
          <div className="space-y-1.5">
            <Label htmlFor="file-category">Group</Label>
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
          <div className="space-y-1.5">
            <Label htmlFor="file-description">Description (optional)</Label>
            <Input
              id="file-description"
              placeholder="e.g. Complete source code, ready to deploy"
              value={description}
              maxLength={300}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="file-input"
              className="flex cursor-pointer flex-col items-center rounded-lg border border-dashed border-input bg-muted/40 px-6 py-8 text-center transition-colors hover:bg-muted"
            >
              <UploadCloud className="size-6 text-primary" />
              <span className="mt-2 text-sm font-semibold text-foreground">Choose files to upload</span>
              <span className="mt-1 text-xs text-muted-foreground">
                ZIP archives, PDFs, images, videos and documents, up to 5 GB each. You can pick several at once.
              </span>
            </label>
            <input
              id="file-input"
              ref={inputRef}
              type="file"
              multiple
              className="sr-only"
              onChange={(e) => void handleFiles(e.target.files)}
            />
          </div>
          {uploads.length > 0 ? (
            <ul className="space-y-3 sm:col-span-2" aria-label="Uploads">
              {uploads.map((u) => (
                <li key={u.id} className="rounded-lg border px-4 py-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                    <p className="truncate text-sm font-medium">{u.name}</p>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      {u.state === "uploading" ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" /> {u.percent}%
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
                  {u.state === "uploading" ? <Progress value={u.percent} className="mt-2 h-1.5" /> : null}
                  {u.error ? <p className="mt-1 text-xs text-destructive">{u.error}</p> : null}
                </li>
              ))}
            </ul>
          ) : null}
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
