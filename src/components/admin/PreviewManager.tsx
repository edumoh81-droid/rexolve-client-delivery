import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Images, Trash2 } from "lucide-react";
import { DropZone } from "@/components/admin/DropZone";
import { toast } from "sonner";
import { EmptyState, Panel, PanelHeader } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { previewsQuery } from "@/lib/admin-data";
import { removeStorageObjects } from "@/lib/storage-cleanup";
import { STORAGE_BUCKET, type ProjectPreview } from "@/lib/types";
import { previewFilesFrom, uploadPreview, type PickedItem } from "@/lib/upload-items";


export function PreviewManager({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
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

  async function handleItems(items: PickedItem[]) {
    const base = previews.data?.length ?? 0;
    for (const [index, file] of previewFilesFrom(items).entries()) {
      setProgress({ name: file.name, percent: 0 });
      try {
        await uploadPreview(projectId, file, base + index, (percent) => setProgress({ name: file.name, percent }));
      } catch (e) {
        toast.error(`${file.name}: ${e instanceof Error ? e.message : "upload failed"}`);
      }
    }
    setProgress(null);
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
    const { data, error } = await supabase.from("project_previews").delete().eq("id", preview.id).select("id").maybeSingle();
    if (error) {
      toast.error("We couldn't remove that preview.");
      return;
    }
    if (!data) {
      toast.error("The preview was not removed. It may no longer exist or your access may have changed.");
      return;
    }
    try {
      await removeStorageObjects(supabase.storage.from(STORAGE_BUCKET), [preview.storage_path]);
    } catch {
      await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "previews"] });
      toast.error("The preview record was removed, but its private Storage object could not be deleted.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["projects", projectId, "previews"] });
    toast.success("Preview removed");
  }

  return (
    <Panel>
      <PanelHeader
        title="Screenshots and demo videos"
        description="Shown at the top of the client's delivery page."
      />
      <div className="border-b p-5">
        <DropZone
          name="previews"
          title="Drop screenshots or videos here"
          hint="Images, and MP4 or WebM videos. You can drop a whole folder of screenshots."
          accept="image/*,video/mp4,video/webm"
          disabled={progress !== null}
          onItems={(items) => void handleItems(items)}
        />
      </div>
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
