import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FolderKanban, PlusCircle, Search } from "lucide-react";
import { z } from "zod";
import { ProjectStatusBadge } from "@/components/admin/badges";
import { EmptyState, LoadError, PageHeader, Panel, RowsSkeleton } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { projectsQuery } from "@/lib/admin-data";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/projects/")({
  validateSearch: z.object({ q: z.string().optional(), status: z.string().optional() }),
  head: () => ({ meta: [{ title: "Projects — Rexolve Drop" }] }),
  component: ProjectsPage,
});

function ProjectsPage() {
  const { q = "", status = "all" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const projects = useQuery(projectsQuery);

  const term = q.trim().toLowerCase();
  const rows = (projects.data ?? []).filter((p) => {
    if (status !== "all" && p.status !== status) return false;
    if (!term) return true;
    return [p.name, p.reference, p.client_name, p.client_organization ?? ""].some((v) => v.toLowerCase().includes(term));
  });

  function setFilter(key: "q" | "status", value: string) {
    void navigate({
      to: ".",
      search: (prev) => {
        const next = { ...prev };
        if (!value || value === "all") delete next[key];
        else next[key] = value;
        return next;
      },
      replace: true,
    });
  }

  return (
    <div>
      <PageHeader
        title="Projects"
        description="Every delivery you've prepared and where it stands."
        actions={
          <Button asChild>
            <Link to="/admin/projects/new">
              <PlusCircle />
              Create project
            </Link>
          </Button>
        }
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search projects"
            placeholder="Search by project, client or reference"
            className="pl-9"
            value={q}
            onChange={(e) => setFilter("q", e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={(v) => setFilter("status", v)}>
          <SelectTrigger aria-label="Project stage">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All stages</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="ready">Ready for client</SelectItem>
            <SelectItem value="delivered">Delivered</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Panel>
        {projects.isPending ? (
          <RowsSkeleton />
        ) : projects.isError ? (
          <LoadError message="We couldn't load your projects. Refresh to try again." />
        ) : (projects.data ?? []).length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No projects yet"
            description="Create a project, drop in the finished work and send your client a private link."
            action={
              <Button asChild>
                <Link to="/admin/projects/new">Create your first project</Link>
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <EmptyState icon={Search} title="No matches" description="No project matches these filters. Try a different search." />
        ) : (
          <ul className="divide-y">
            <li className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_10rem_8rem] gap-4 px-5 py-2.5 text-xs font-semibold text-muted-foreground lg:grid">
              <span>Project</span>
              <span>Client</span>
              <span>Stage</span>
              <span>Created</span>
            </li>
            {rows.map((p) => (
              <li key={p.id}>
                <Link
                  to="/admin/projects/$projectId"
                  params={{ projectId: p.id }}
                  className="grid gap-2 px-5 py-4 transition-colors hover:bg-muted/60 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_10rem_8rem] lg:items-center lg:gap-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{p.name}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{p.reference}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm text-foreground">{p.client_name || "No client yet"}</p>
                    {p.client_organization ? (
                      <p className="truncate text-xs text-muted-foreground">{p.client_organization}</p>
                    ) : null}
                  </div>
                  <div>
                    <ProjectStatusBadge status={p.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">{formatDate(p.created_at)}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
