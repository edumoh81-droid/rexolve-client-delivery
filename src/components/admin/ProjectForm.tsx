import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Panel, PanelHeader } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { logAdminActivity } from "@/lib/admin-data";
import { formatMoney } from "@/lib/format";
import type { Project } from "@/lib/types";

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^https?:\/\/\S+$/.test(v), "Links must start with http:// or https://");
const money = z.coerce.number("Enter an amount").min(0, "Amounts can't be negative").max(1_000_000_000_000);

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
  total_price: money,
  amount_paid_offline: money,
  min_partial_amount: z.string().trim(),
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
    total_price: project ? String(project.total_price) : "",
    amount_paid_offline: project ? String(project.amount_paid_offline) : "",
    min_partial_amount: project?.min_partial_amount != null ? String(project.min_partial_amount) : "",
    preview_url: project?.preview_url ?? "",
    video_url: project?.video_url ?? "",
    delivery_instructions: project?.delivery_instructions ?? "",
  });
  const [paymentRequired, setPaymentRequired] = useState(project?.payment_required ?? true);
  const [allowPartial, setAllowPartial] = useState(project?.allow_partial_payments ?? false);
  const [busy, setBusy] = useState<null | "draft" | "ready" | "save">(null);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  const currency = project?.currency ?? "NGN";
  const paidOnline = Number(project?.amount_paid_online ?? 0);
  const outstanding = Math.max(
    (Number(fields.total_price) || 0) - (Number(fields.amount_paid_offline) || 0) - paidOnline,
    0,
  );

  async function save(intent: "draft" | "ready" | "save") {
    setError(null);
    const parsed = schema.safeParse({
      ...fields,
      total_price: fields.total_price === "" ? "0" : fields.total_price,
      amount_paid_offline: fields.amount_paid_offline === "" ? "0" : fields.amount_paid_offline,
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check the form");
    const v = parsed.data;
    const status = intent === "save" ? (project?.status ?? "draft") : intent;
    if (v.amount_paid_offline + paidOnline > v.total_price && v.total_price > 0) {
      return setError("The amount already paid can't be more than the total price.");
    }
    if (status !== "draft") {
      if (!v.client_name) return setError("Add the client's name before making this project available.");
      if (paymentRequired && v.total_price <= 0) {
        return setError("Set a total price, or turn off 'Payment required to unlock'.");
      }
    }
    let minPartial: number | null = null;
    if (allowPartial && v.min_partial_amount !== "") {
      minPartial = Number(v.min_partial_amount);
      if (!Number.isFinite(minPartial) || minPartial <= 0) return setError("Enter a valid minimum part payment.");
    }

    const values = {
      name: v.name,
      client_name: v.client_name,
      client_organization: v.client_organization || null,
      client_email: v.client_email || null,
      description: v.description || null,
      delivery_date: v.delivery_date || null,
      total_price: v.total_price,
      amount_paid_offline: v.amount_paid_offline,
      payment_required: paymentRequired,
      allow_partial_payments: allowPartial,
      min_partial_amount: minPartial,
      preview_url: v.preview_url || null,
      video_url: v.video_url || null,
      delivery_instructions: v.delivery_instructions || null,
      status,
    };

    setBusy(intent);
    let saved: Project | null = null;
    let failure: string | null = null;
    if (project) {
      const { data, error: e } = await supabase.from("projects").update(values).eq("id", project.id).select("*").single();
      saved = data;
      failure = e?.message ?? null;
      if (saved) await logAdminActivity(saved.id, "project_updated", "Project details updated");
    } else {
      const { data: settings } = await supabase.from("admin_settings").select("currency").maybeSingle();
      const { data: userData } = await supabase.auth.getUser();
      const { data, error: e } = await supabase
        .from("projects")
        .insert({ ...values, currency: settings?.currency ?? "NGN", created_by: userData.user?.id ?? null })
        .select("*")
        .single();
      saved = data;
      failure = e?.message ?? null;
    }
    setBusy(null);
    if (!saved) return setError(failure ?? "We couldn't save the project.");
    await queryClient.invalidateQueries({ queryKey: ["projects"] });
    await queryClient.invalidateQueries({ queryKey: ["activity"] });
    toast.success(project ? "Project saved" : status === "draft" ? "Draft saved" : "Project created");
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
          <Field id="client_email" label="Client email" hint="Used for the payment receipt.">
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
        <PanelHeader title="Price and payment" description={`Amounts are in ${currency}.`} />
        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <Field id="total_price" label="Total project price">
            <Input id="total_price" type="number" inputMode="decimal" min="0" step="0.01" value={fields.total_price} onChange={set("total_price")} />
          </Field>
          <Field id="amount_paid_offline" label="Amount already paid" hint="Deposits and transfers received outside Rexolve Drop.">
            <Input
              id="amount_paid_offline"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={fields.amount_paid_offline}
              onChange={set("amount_paid_offline")}
            />
          </Field>
          <div className="rounded-lg bg-muted px-4 py-3">
            <p className="text-xs font-medium text-muted-foreground">Outstanding balance</p>
            <p className="mt-1 text-lg font-semibold" data-testid="outstanding-preview">
              {formatMoney(outstanding, currency)}
            </p>
            {paidOnline > 0 ? (
              <p className="text-xs text-muted-foreground">Includes {formatMoney(paidOnline, currency)} paid online</p>
            ) : null}
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-lg border px-4 py-3 sm:col-span-3">
            <div className="min-w-0">
              <Label htmlFor="payment_required">Payment required to unlock</Label>
              <p className="text-xs text-muted-foreground">
                Files stay locked until the outstanding balance is fully paid. Turn off to deliver without payment.
              </p>
            </div>
            <Switch id="payment_required" checked={paymentRequired} onCheckedChange={setPaymentRequired} />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-lg border px-4 py-3 sm:col-span-3">
            <div className="min-w-0">
              <Label htmlFor="allow_partial">Allow part payments</Label>
              <p className="text-xs text-muted-foreground">
                The client can pay in instalments. Files still unlock only when nothing is owed.
              </p>
            </div>
            <Switch id="allow_partial" checked={allowPartial} onCheckedChange={setAllowPartial} />
          </div>
          {allowPartial ? (
            <Field id="min_partial_amount" label="Minimum part payment (optional)">
              <Input
                id="min_partial_amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={fields.min_partial_amount}
                onChange={set("min_partial_amount")}
              />
            </Field>
          ) : null}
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
              hint="Setup steps and handover notes. Clients only see this after the project is unlocked."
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
