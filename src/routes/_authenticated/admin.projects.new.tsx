import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PageHeader } from "@/components/admin/page";
import { ProjectForm } from "@/components/admin/ProjectForm";

export const Route = createFileRoute("/_authenticated/admin/projects/new")({
  head: () => ({ meta: [{ title: "Create project — Rexolve Drop" }] }),
  component: NewProjectPage,
});

function NewProjectPage() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Create project"
        description="Start with the details. You'll add files, screenshots and the client link on the next screen."
      />
      <ProjectForm
        onSaved={(project) =>
          void navigate({ to: "/admin/projects/$projectId", params: { projectId: project.id }, search: { tab: "files" } })
        }
      />
    </div>
  );
}
