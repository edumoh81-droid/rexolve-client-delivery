import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Panel, PanelHeader } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { logAdminActivity } from "@/lib/admin-data";
import type { Project } from "@/lib/types";

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "Links must start with http:// or https://");

const schema = z.object({
  name: z.string().trim().min(1, "Give the project a name").max(150),
  client_name: z.string().trim().max(150),
  client_organization: z.string().trim().max(150),
  client_email: z
    .string()
    .trim()
    .max(255)
    .refine((v) => v === "" || z.string().email().safeParse(v).success, "Enter a valid client email"),
  description: z.string().trim().max(5000),
  delivery_date: z.string(),
  preview_url: optionalUrl,
  video_url: optionalUrl,
  delivery_instructions: z.string().trim().max(10000),
});

type Fields = Record<keyof z.input<typeof schema>, string>;

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function ProjectForm({
  project,
  onSaved,
  extra,
}: {
  project?: Project;
  onSaved: (project: Project) => void;
  extra?: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const [fields, setFields] = useState<Fields>({
    name: project?.name ?? "",
    client_name: project?.client_name ?? "",
    client_organization: project?.client_organization ?? "",
    client_email: project?.client_email ?? "",
    description: project?.description ?? "",
    delivery_date: project?.delivery_date ?? "",
    preview_url: project?.preview_url ?? "",
    video_url: project?.video_url ?? "",
    delivery_instructions: project?.delivery_instructions ?? "",
  });
  const [busy, setBusy] = useState<null | "draft" | "ready" | "save">(null);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  async function save(intent: "draft" | "ready" | "save") {
    setError(null);
    const parsed = schema.safeParse(fields);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    const v = parsed.data;
    const status = intent === "save" ? (project?.status ?? "draft") : intent;
    if (status !== "draft" && !v.client_name) {
      setError("Add the client's name before making this project available.");
      return;
    }
    const values = {
      name: v.name,
      client_name: v.client_name,
      client_organization: v.client_organization || null,
      client_email: v.client_email || null,
      description: v.description || null,
      delivery_date: v.delivery_date || null,
      preview_url: v.preview_url || null,
      video_url: v.video_url || null,
      delivery_instructions: v.delivery_instructions || null,
      status,
    };

    setBusy(intent);
    let saved: Project | null = null;
    let failure: string | null = null;
    let activityLogFailed = false;
    if (project) {
      const { data, error: e } = await supabase.from("projects").update(values).eq("id", project.id).select("*").single();
      saved = data;
      failure = e?.message ?? null;
      if (saved) {
        try {
          await logAdminActivity(saved.id, "project_updated", "Project details updated");
        } catch {
          activityLogFailed = true;
        }
      }
    } else {
      const { data: userData } = await supabase.auth.getUser();
      const { data, error: e } = await supabase
        .from("projects")
        .insert({ ...values, created_by: userData.user?.id ?? null })
        .select("*")
        .single();
      saved = data;
      failure = e?.message ?? null;
    }
    setBusy(null);
    if (!saved) {
      setError(failure ?? "We couldn't save the project.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["projects"] });
    await queryClient.invalidateQueries({ queryKey: ["activity"] });
    toast.success(project ? "Project saved" : status === "draft" ? "Draft saved" : "Project created");
    if (activityLogFailed) toast.error("Project changes were saved, but the activity history entry could not be recorded.");
    onSaved(saved);
  }

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save(project ? "save" : "ready");
      }}
    >
      <Panel>
        <PanelHeader title="Project" description="What you built and who it's for." />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field id="name" label="Project name">
              <Input id="name" value={fields.name} onChange={set("name")} />
            </Field>
          </div>
          <Field id="client_name" label="Client name">
            <Input id="client_name" value={fields.client_name} onChange={set("client_name")} />
          </Field>
          <Field id="client_organization" label="Client organization (optional)">
            <Input id="client_organization" value={fields.client_organization} onChange={set("client_organization")} />
          </Field>
          <Field id="client_email" label="Client email (optional)">
            <Input id="client_email" type="email" value={fields.client_email} onChange={set("client_email")} />
          </Field>
          <Field id="delivery_date" label="Delivery date">
            <Input id="delivery_date" type="date" value={fields.delivery_date} onChange={set("delivery_date")} />
          </Field>
          <div className="sm:col-span-2">
            <Field id="description" label="Project description">
              <Textarea id="description" rows={4} value={fields.description} onChange={set("description")} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <p className="text-sm font-medium">Project reference</p>
            <p className="mt-1 font-mono text-sm text-muted-foreground">
              {project ? project.reference : "Generated automatically when you save"}
            </p>
          </div>
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Preview and handover" description="Shown on the client's delivery page." />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field id="preview_url" label="Live preview link (optional)">
            <Input id="preview_url" type="url" placeholder="https://" value={fields.preview_url} onChange={set("preview_url")} />
          </Field>
          <Field id="video_url" label="Demonstration video link (optional)" hint="YouTube, Vimeo, Loom or a direct video link.">
            <Input id="video_url" type="url" placeholder="https://" value={fields.video_url} onChange={set("video_url")} />
          </Field>
          <div className="sm:col-span-2">
            <Field
              id="delivery_instructions"
              label="Delivery instructions"
              hint="Setup steps and handover notes, shown on the client's delivery page."
            >
              <Textarea id="delivery_instructions" rows={5} value={fields.delivery_instructions} onChange={set("delivery_instructions")} />
            </Field>
          </div>
        </div>
      </Panel>

      {extra}

      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        {project ? (
          <Button type="submit" disabled={busy !== null}>
            {busy === "save" ? <Loader2 className="animate-spin" /> : null}
            Save changes
          </Button>
        ) : (
          <>
            <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void save("draft")}>
              {busy === "draft" ? <Loader2 className="animate-spin" /> : null}
              Save as draft
            </Button>
            <Button type="submit" disabled={busy !== null}>
              {busy === "ready" ? <Loader2 className="animate-spin" /> : null}
              Create project
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
