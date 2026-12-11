import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Images, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, Panel, PanelHeader } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { previewsQuery } from "@/lib/admin-data";
import { STORAGE_BUCKET, type ProjectPreview } from "@/lib/types";
import { storagePath, uploadPrivateFile } from "@/lib/upload";

const MAX_IMAGE = 15 * 1024 * 1024;
const MAX_VIDEO = 500 * 1024 * 1024;

export function PreviewManager({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ name: string; percent: number } | null>(null);

  const previews = useQuery(previewsQuery(projectId));
  const urls = useQuery({
    queryKey: ["projects", projectId, "previews", "urls", (previews.data ?? []).map((p) => p.id).join(",")],
    enabled: (previews.data ?? []).length > 0,
    queryFn: async () => {
      const list = previews.data ?? [];
      const { data, error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrls(
          list.map((p) => p.storage_path),
          3600,
        );
      if (error) throw new Error(error.message);
      return Object.fromEntries(list.map((p, i) => [p.id, data[i]?.signedUrl ?? ""]));
    },
  });

  async function handleFiles(selected: FileList | null) {
    if (!selected) return;
    const base = previews.data?.length ?? 0;
    for (const [index, file] of Array.from(selected).entries()) {
      const isImage = file.type.startsWith("image/");
      const isVideo = file.type === "video/mp4" || file.type === "video/webm";
      if (!isImage && !isVideo) {
        toast.error(`${file.name}: use an image, or an MP4 or WebM video.`);
        continue;
      }
      if (file.size > (isImage ? MAX_IMAGE : MAX_VIDEO)) {
        toast.error(`${file.name} is too large (${isImage ? "15 MB" : "500 MB"} maximum).`);
        continue;
      }
      const path = storagePath(projectId, "previews", file.name);
      setProgress({ name: file.name, percent: 0 });
      try {
        await uploadPrivateFile(path, file, (percent) => setProgress({ name: file.name, percent }));
        const { error } = await supabase.from("project_previews").insert({
          project_id: projectId,
          kind: isVideo ? "video" : "screenshot",
          storage_path: path,
          sort_order: base + index,
        });
        if (error) {
          await supabase.storage.from(STORAGE_BUCKET).remove([path]);
          throw new Error(error.message);
        }
      } catch (e) {
        toast.error(`${file.name}: ${e instanceof Error ? e.message : "upload failed"}`);
      }
    }
    setProgress(null);
    if (inputRef.current) inputRef.current.value = "";
    await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "previews"] });
  }

  async function saveCaption(preview: ProjectPreview, caption: string) {
    const next = caption.trim() || null;
    if (next === preview.caption) return;
    const { error } = await supabase.from("project_previews").update({ caption: next }).eq("id", preview.id);
    if (error) toast.error("We couldn't save that caption.");
    await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "previews"] });
  }

  async function remove(preview: ProjectPreview) {
    if (!window.confirm("Remove this preview from the client page?")) return;
    const { error } = await supabase.from("project_previews").delete().eq("id", preview.id);
    if (error) return toast.error("We couldn't remove that preview.");
    await supabase.storage.from(STORAGE_BUCKET).remove([preview.storage_path]);
    await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "previews"] });
  }

  return (
    <Panel>
      <PanelHeader
        title="Screenshots and demo videos"
        description="Clients see these before paying, so show the finished work without giving it away."
        action={
          <>
            <Button size="sm" variant="outline" disabled={progress !== null} onClick={() => inputRef.current?.click()}>
              {progress ? <Loader2 className="animate-spin" /> : <ImagePlus />}
              Add previews
            </Button>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="image/*,video/mp4,video/webm"
              className="sr-only"
              aria-label="Add screenshots or videos"
              onChange={(e) => void handleFiles(e.target.files)}
            />
          </>
        }
      />
      {progress ? (
        <div className="border-b px-5 py-3">
          <p className="truncate text-xs text-muted-foreground">
            Uploading {progress.name} · {progress.percent}%
          </p>
          <Progress value={progress.percent} className="mt-1.5 h-1.5" />
        </div>
      ) : null}
      {previews.isPending ? (
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="aspect-video" />
          <Skeleton className="aspect-video" />
        </div>
      ) : (previews.data ?? []).length === 0 ? (
        <EmptyState
          icon={Images}
          title="No previews yet"
          description="Add screenshots or a short demo video so the client can see what they're receiving."
        />
      ) : (
        <ul className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {(previews.data ?? []).map((p) => {
            const url = urls.data?.[p.id];
            return (
              <li key={p.id} className="overflow-hidden rounded-lg border">
                <div className="relative aspect-video bg-muted">
                  {!url ? (
                    <Skeleton className="size-full rounded-none" />
                  ) : p.kind === "video" ? (
                    <video src={url} controls preload="metadata" className="size-full object-contain" />
                  ) : (
                    <img src={url} alt={p.caption ?? "Project screenshot"} loading="lazy" className="size-full object-cover" />
                  )}
                  <Button
                    variant="secondary"
                    size="icon"
                    className="absolute top-2 right-2 size-8"
                    aria-label="Remove preview"
                    onClick={() => void remove(p)}
                  >
                    <Trash2 className="text-destructive" />
                  </Button>
                </div>
                <Input
                  aria-label="Caption"
                  className="h-9 rounded-none border-0 border-t text-sm shadow-none"
                  placeholder="Add a caption"
                  defaultValue={p.caption ?? ""}
                  maxLength={150}
                  onBlur={(e) => void saveCaption(p, e.target.value)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
