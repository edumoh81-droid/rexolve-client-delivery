import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Folder, File as FileIcon, X } from "lucide-react";
import { toast } from "sonner";
import { DropZone } from "@/components/admin/DropZone";
import { UploadList, type UploadItem } from "@/components/admin/FileManager";
import { PageHeader, Panel, PanelHeader } from "@/components/admin/page";
import { ProjectForm } from "@/components/admin/ProjectForm";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { logAdminActivity } from "@/lib/admin-data";
import { formatBytes } from "@/lib/format";
import { FILE_CATEGORIES, type FileCategory, type Project } from "@/lib/types";
import { previewFilesFrom, uploadDeliverable, uploadPreview, type PickedItem } from "@/lib/upload-items";

export const Route = createFileRoute("/_authenticated/admin/projects/new")({
  head: () => ({ meta: [{ title: "Create project — Rexolve Drop" }] }),
  component: NewProjectPage,
});

type Staged = { item: PickedItem; category: FileCategory };

function NewProjectPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [staged, setStaged] = useState<Staged[]>([]);
  const [previews, setPreviews] = useState<File[]>([]);
  const [saved, setSaved] = useState<Project | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [finished, setFinished] = useState(false);

  const open = (project: Project) =>
    navigate({ to: "/admin/projects/$projectId", params: { projectId: project.id }, search: { tab: "files" } });

  async function afterSave(project: Project) {
    if (staged.length === 0 && previews.length === 0) {
      await open(project);
      return;
    }
    setSaved(project);
    const rows: UploadItem[] = [
      ...staged.map(({ item }) => ({
        id: item.id,
        name: item.kind === "folder" ? `${item.name} (folder, ${item.files.length} files)` : item.name,
        percent: 0,
        stage: "uploading" as const,
        state: "waiting" as const,
      })),
      ...previews.map((file, i) => ({
        id: `preview-${i}`,
        name: file.name,
        percent: 0,
        stage: "uploading" as const,
        state: "waiting" as const,
      })),
    ];
    setUploads(rows);
    const patch = (id: string, change: Partial<UploadItem>) =>
      setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...change } : u)));

    let order = 0;
    let stored = 0;
    let failed = 0;
    for (const { item, category } of staged) {
      patch(item.id, { state: "working" });
      try {
        const count = await uploadDeliverable(project.id, item, category, order, (percent, stage) =>
          patch(item.id, { percent, stage }),
        );
        order += count;
        stored += count;
        patch(item.id, { percent: 100, state: "done" });
      } catch (e) {
        failed++;
        patch(item.id, { state: "error", error: e instanceof Error ? e.message : "Upload failed." });
      }
    }
    for (const [i, file] of previews.entries()) {
      const id = `preview-${i}`;
      patch(id, { state: "working" });
      try {
        await uploadPreview(project.id, file, i, (percent) => patch(id, { percent }));
        patch(id, { percent: 100, state: "done" });
      } catch (e) {
        failed++;
        patch(id, { state: "error", error: e instanceof Error ? e.message : "Upload failed." });
      }
    }
    if (stored > 0) {
      try {
        await logAdminActivity(project.id, "files_uploaded", `${stored} file${stored === 1 ? "" : "s"} uploaded`);
      } catch {
        toast.error("Project files were uploaded, but the activity history entry could not be recorded.");
      }
    }
    await queryClient.invalidateQueries({ queryKey: ["projects", project.id] });
    if (failed === 0) await open(project);
    else setFinished(true);
  }

  if (saved) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title={finished ? "Some uploads didn't finish" : "Uploading your files"}
          description={
            finished
              ? `"${saved.name}" was saved. You can add the files that failed from the project page.`
              : `"${saved.name}" is saved. Keep this page open until the uploads finish.`
          }
        />
        <Panel className="p-5">
          <UploadList uploads={uploads} />
          {finished ? (
            <Button className="mt-4" onClick={() => void open(saved)}>
              Continue to project
            </Button>
          ) : null}
        </Panel>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Create project" description="Add the details and drop in the finished work. You'll get the client link on the next screen." />
      <ProjectForm
        onSaved={(project) => void afterSave(project)}
        extra={
          <>
            <Panel>
              <PanelHeader title="Project files" description="Stored privately and uploaded when you save. Clients download them from their private link." />
              <div className="space-y-4 p-5">
                <DropZone
                  name="deliverables"
                  title="Drop files or folders here"
                  hint="Any file type, any number of files. A folder is packed into a single ZIP for the client."
                  onItems={(items) => setStaged((list) => [...list, ...items.map((item) => ({ item, category: "source" as const }))])}
                />
                {staged.length > 0 ? (
                  <ul className="divide-y rounded-lg border" aria-label="Files to upload">
                    {staged.map(({ item, category }) => (
                      <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 sm:grid-cols-[auto_minmax(0,1fr)_11rem_auto]">
                        {item.kind === "folder" ? (
                          <Folder className="size-4 text-primary" />
                        ) : (
                          <FileIcon className="size-4 text-muted-foreground" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{item.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {item.kind === "folder" ? `Folder · ${item.files.length} files · ` : ""}
                            {formatBytes(item.size)}
                          </p>
                        </div>
                        <div className="col-span-3 row-start-2 sm:col-span-1 sm:row-start-auto">
                          <Select
                            value={category}
                            onValueChange={(v) =>
                              setStaged((list) => list.map((s) => (s.item.id === item.id ? { ...s, category: v as FileCategory } : s)))
                            }
                          >
                            <SelectTrigger aria-label={`Group for ${item.name}`} className="h-8">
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
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => setStaged((list) => list.filter((s) => s.item.id !== item.id))}
                        >
                          <X />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </Panel>

            <Panel>
              <PanelHeader title="Screenshots and demo videos" description="Shown at the top of the client's delivery page." />
              <div className="space-y-4 p-5">
                <DropZone
                  name="previews"
                  title="Drop screenshots or videos here"
                  hint="Images, and MP4 or WebM videos. You can drop a whole folder of screenshots."
                  accept="image/*,video/mp4,video/webm"
                  onItems={(items) => setPreviews((list) => [...list, ...previewFilesFrom(items)])}
                />
                {previews.length > 0 ? (
                  <ul className="divide-y rounded-lg border" aria-label="Previews to upload">
                    {previews.map((file, i) => (
                      <li key={`${file.name}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2">
                        <p className="truncate text-sm">
                          {file.name} <span className="text-xs text-muted-foreground">· {formatBytes(file.size)}</span>
                        </p>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={`Remove ${file.name}`}
                          onClick={() => setPreviews((list) => list.filter((_, j) => j !== i))}
                        >
                          <X />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </Panel>
          </>
        }
      />
    </div>
  );
}
