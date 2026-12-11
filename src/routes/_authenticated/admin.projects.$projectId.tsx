import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FolderX, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { PaymentStatusBadge, ProjectStatusBadge } from "@/components/admin/badges";
import { DeliveryLinkPanel } from "@/components/admin/DeliveryLinkPanel";
import { FileManager } from "@/components/admin/FileManager";
import { HistoryPanel } from "@/components/admin/HistoryPanel";
import { EmptyState, LoadError, Panel } from "@/components/admin/page";
import { PreviewManager } from "@/components/admin/PreviewManager";
import { ProjectForm } from "@/components/admin/ProjectForm";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { logAdminActivity, projectQuery } from "@/lib/admin-data";
import { formatMoney } from "@/lib/format";
import { STORAGE_BUCKET, type Project, type ProjectStatus } from "@/lib/types";

const TABS = ["details", "files", "previews", "link", "history"] as const;

export const Route = createFileRoute("/_authenticated/admin/projects/$projectId")({
  validateSearch: z.object({ tab: z.string().optional() }),
  head: () => ({ meta: [{ title: "Project — Rexolve Drop" }] }),
  component: ProjectPage,
});

function ProjectPage() {
  const { projectId } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const project = useQuery(projectQuery(projectId));
  const current = TABS.find((t) => t === tab) ?? "details";

  if (project.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-10 w-full max-w-md" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (project.isError) return <LoadError message="We couldn't load this project. Refresh to try again." />;
  if (!project.data) {
    return (
      <Panel>
        <EmptyState
          icon={FolderX}
          title="Project not found"
          description="It may have been deleted."
          action={
            <Button asChild variant="outline">
              <Link to="/admin/projects">Back to projects</Link>
            </Button>
          }
        />
      </Panel>
    );
  }
  const p = project.data;

  return (
    <div>
      <Link to="/admin/projects" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Projects
      </Link>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold text-foreground">{p.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-muted-foreground">{p.reference}</span>
            <ProjectStatusBadge status={p.status} />
            <PaymentStatusBadge status={p.payment_status} />
            <span className="text-xs text-muted-foreground">
              {formatMoney(Number(p.outstanding_balance ?? 0), p.currency)} outstanding
            </span>
          </div>
        </div>
        <StatusActions project={p} />
      </div>

      <Tabs
        value={current}
        onValueChange={(value) => void navigate({ to: ".", search: { tab: value }, replace: true })}
      >
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="files">Files</TabsTrigger>
            <TabsTrigger value="previews">Previews</TabsTrigger>
            <TabsTrigger value="link">Delivery link</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="details" className="mt-5">
          <ProjectForm key={p.updated_at} project={p} onSaved={() => undefined} />
        </TabsContent>
        <TabsContent value="files" className="mt-5">
          <FileManager projectId={p.id} />
        </TabsContent>
        <TabsContent value="previews" className="mt-5">
          <PreviewManager projectId={p.id} />
        </TabsContent>
        <TabsContent value="link" className="mt-5">
          <DeliveryLinkPanel project={p} />
        </TabsContent>
        <TabsContent value="history" className="mt-5">
          <HistoryPanel project={p} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StatusActions({ project }: { project: Project }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const setStatus = useMutation({
    mutationFn: async (status: ProjectStatus) => {
      if (status === "ready") {
        if (!project.client_name) throw new Error("Add the client's name in Details first.");
        if (project.payment_required && Number(project.total_price) <= 0) {
          throw new Error("Set a total price in Details, or turn off 'Payment required to unlock'.");
        }
      }
      const { error } = await supabase.from("projects").update({ status }).eq("id", project.id);
      if (error) throw new Error("We couldn't update the project.");
      const label = { draft: "Moved back to draft", ready: "Marked ready for the client", delivered: "Marked delivered", archived: "Archived" };
      await logAdminActivity(project.id, "status_changed", label[status]);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Project updated");
    },
    onError: (e) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { data: paths } = await supabase.storage.from(STORAGE_BUCKET).list(`${project.id}/files`, { limit: 1000 });
      const { data: previewPaths } = await supabase.storage.from(STORAGE_BUCKET).list(`${project.id}/previews`, { limit: 1000 });
      const { error } = await supabase.from("projects").delete().eq("id", project.id);
      if (error) {
        throw new Error(
          error.code === "23503"
            ? "This project has payment records, so it can't be deleted. Archive it instead."
            : "We couldn't delete the project.",
        );
      }
      const all = [
        ...(paths ?? []).map((f) => `${project.id}/files/${f.name}`),
        ...(previewPaths ?? []).map((f) => `${project.id}/previews/${f.name}`),
      ];
      if (all.length > 0) await supabase.storage.from(STORAGE_BUCKET).remove(all);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      toast.success("Project deleted");
      await navigate({ to: "/admin/projects" });
    },
    onError: (e) => toast.error(e.message),
  });

  const busy = setStatus.isPending || remove.isPending;
  return (
    <div className="flex shrink-0 flex-wrap gap-2">
      {busy ? <Loader2 className="size-4 animate-spin self-center text-muted-foreground" /> : null}
      {project.status === "draft" ? (
        <Button disabled={busy} onClick={() => setStatus.mutate("ready")}>
          Mark ready for client
        </Button>
      ) : null}
      {project.status === "ready" ? (
        <Button variant="outline" disabled={busy} onClick={() => setStatus.mutate("draft")}>
          Move back to draft
        </Button>
      ) : null}
      {project.status === "archived" ? (
        <Button variant="outline" disabled={busy} onClick={() => setStatus.mutate("ready")}>
          Restore
        </Button>
      ) : (
        <Button variant="outline" disabled={busy} onClick={() => setStatus.mutate("archived")}>
          Archive
        </Button>
      )}
      <Button
        variant="outline"
        size="icon"
        aria-label="Delete project"
        disabled={busy}
        onClick={() => {
          if (window.confirm(`Delete "${project.name}" and all its files? This can't be undone.`)) remove.mutate();
        }}
      >
        <Trash2 className="text-destructive" />
      </Button>
    </div>
  );
}
