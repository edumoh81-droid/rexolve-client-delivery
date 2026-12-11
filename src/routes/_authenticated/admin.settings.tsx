import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, CircleAlert, Copy, Loader2, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { LoadError, PageHeader, Panel, PanelHeader, RowsSkeleton } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { addAdmin, getIntegrationStatus, listAdmins } from "@/lib/admin.functions";
import { settingsQuery } from "@/lib/admin-data";
import { FLUTTERWAVE_WEBHOOK_URL } from "@/lib/app-config";
import { formatDate } from "@/lib/format";
import { newPassword } from "@/lib/password";
import type { AdminSettings } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({ meta: [{ title: "Settings — Rexolve Drop" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const settings = useQuery(settingsQuery);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Settings" description="Brand, payments, delivery defaults and who can sign in." />
      {settings.isPending ? (
        <Panel>
          <RowsSkeleton />
        </Panel>
      ) : settings.isError ? (
        <LoadError message="We couldn't load settings. Refresh to try again." />
      ) : (
        <div className="space-y-5">
          <SettingsForm key={settings.data.updated_at} settings={settings.data} />
          <Integrations />
          <Administrators />
        </div>
      )}
    </div>
  );
}

const schema = z.object({
  product_name: z.string().trim().min(1, "Enter the product name").max(80),
  tagline: z.string().trim().max(120),
  support_email: z
    .string()
    .trim()
    .max(255)
    .refine((v) => v === "" || z.string().email().safeParse(v).success, "Enter a valid support email"),
  reference_prefix: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{2,8}$/, "The reference prefix is 2 to 8 letters or numbers"),
  certificate_issuer: z.string().trim().min(1, "Enter who issues certificates").max(120),
  certificate_note: z.string().trim().max(600),
  certificate_ownership_terms: z.string().trim().max(2000),
});

function SettingsForm({ settings }: { settings: AdminSettings }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState({
    product_name: settings.product_name,
    tagline: settings.tagline,
    support_email: settings.support_email ?? "",
    reference_prefix: settings.reference_prefix,
    certificate_issuer: settings.certificate_issuer,
    certificate_note: settings.certificate_note ?? "",
    certificate_ownership_terms: settings.certificate_ownership_terms ?? "",
  });
  const [currency, setCurrency] = useState(settings.currency);
  const [expiry, setExpiry] = useState(settings.default_link_expiry_days ? String(settings.default_link_expiry_days) : "never");
  const [toggles, setToggles] = useState({
    notify_admin_on_payment: settings.notify_admin_on_payment,
    notify_admin_on_download: settings.notify_admin_on_download,
    notify_client_on_payment: settings.notify_client_on_payment,
  });
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof typeof text) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setText((t) => ({ ...t, [key]: e.target.value }));

  const save = useMutation({
    mutationFn: async () => {
      const parsed = schema.safeParse(text);
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the form");
      const v = parsed.data;
      const { error: e } = await supabase
        .from("admin_settings")
        .update({
          product_name: v.product_name,
          tagline: v.tagline,
          support_email: v.support_email || null,
          reference_prefix: v.reference_prefix.toUpperCase(),
          certificate_issuer: v.certificate_issuer,
          certificate_note: v.certificate_note || null,
          certificate_ownership_terms: v.certificate_ownership_terms || null,
          currency,
          default_link_expiry_days: expiry === "never" ? null : Number(expiry),
          ...toggles,
          updated_at: new Date().toISOString(),
        })
        .eq("id", true);
      if (e) throw new Error("We couldn't save your settings.");
    },
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast.success("Settings saved");
    },
    onError: (e) => setError(e.message),
  });

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <Panel>
        <PanelHeader title="Product and brand" description="Shown on client delivery pages and certificates." />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="product_name">Product name</Label>
            <Input id="product_name" value={text.product_name} onChange={set("product_name")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tagline">Tagline</Label>
            <Input id="tagline" value={text.tagline} onChange={set("tagline")} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="support_email">Support email for clients (optional)</Label>
            <Input id="support_email" type="email" value={text.support_email} onChange={set("support_email")} />
          </div>
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Delivery defaults" />
        <div className="grid gap-4 p-5 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="currency">Payment currency</Label>
            <Select value={currency} onValueChange={setCurrency}>
              <SelectTrigger id="currency">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NGN">Nigerian Naira (NGN)</SelectItem>
                <SelectItem value="USD">US Dollar (USD)</SelectItem>
                <SelectItem value="GBP">British Pound (GBP)</SelectItem>
                <SelectItem value="EUR">Euro (EUR)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Applies to new projects.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="default_expiry">Default link expiry</Label>
            <Select value={expiry} onValueChange={setExpiry}>
              <SelectTrigger id="default_expiry">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="never">Never expires</SelectItem>
                <SelectItem value="7">7 days</SelectItem>
                <SelectItem value="30">30 days</SelectItem>
                <SelectItem value="90">90 days</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reference_prefix">Reference prefix</Label>
            <Input id="reference_prefix" value={text.reference_prefix} onChange={set("reference_prefix")} />
            <p className="font-mono text-xs text-muted-foreground">
              {(text.reference_prefix || "RXD").toUpperCase()}-{new Date().getFullYear()}-1001
            </p>
          </div>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Notifications"
          description="In-app notifications (the bell at the top) are always on. Email delivery isn't set up yet, so these choices take effect once it is."
        />
        <div className="divide-y">
          {(
            [
              ["notify_admin_on_payment", "Email me about payments", "Started, confirmed and failed payments, and unlocks."],
              ["notify_admin_on_download", "Email me about client activity", "When a delivery link is opened or a file is downloaded."],
              ["notify_client_on_payment", "Email clients a confirmation", "Payment confirmation and notice that their project is unlocked."],
            ] as const
          ).map(([key, label, hint]) => (
            <div key={key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-3.5">
              <div className="min-w-0">
                <Label htmlFor={key}>{label}</Label>
                <p className="text-xs text-muted-foreground">{hint}</p>
              </div>
              <Switch id={key} checked={toggles[key]} onCheckedChange={(v) => setToggles((t) => ({ ...t, [key]: v }))} />
            </div>
          ))}
        </div>
      </Panel>

      <Panel>
        <PanelHeader title="Delivery certificate" />
        <div className="grid gap-4 p-5">
          <div className="space-y-1.5">
            <Label htmlFor="certificate_issuer">Issued by</Label>
            <Input id="certificate_issuer" value={text.certificate_issuer} onChange={set("certificate_issuer")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="certificate_note">Closing note (optional)</Label>
            <Textarea id="certificate_note" rows={2} value={text.certificate_note} onChange={set("certificate_note")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="certificate_ownership_terms">Ownership or licence terms (optional)</Label>
            <Textarea
              id="certificate_ownership_terms"
              rows={3}
              value={text.certificate_ownership_terms}
              onChange={set("certificate_ownership_terms")}
            />
            <p className="text-xs text-muted-foreground">
              Leave empty and certificates only confirm delivery. Anything written here is printed on new certificates exactly as typed.
            </p>
          </div>
        </div>
      </Panel>

      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" /> : null}
          Save settings
        </Button>
      </div>
    </form>
  );
}

function StatusRow({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 px-5 py-3.5">
      {ok ? <CheckCircle2 className="mt-0.5 size-4 text-success" /> : <CircleAlert className="mt-0.5 size-4 text-warning" />}
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">
          {label}: {ok ? "Connected" : "Not set up"}
        </p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}

function Integrations() {
  const fetchStatus = useServerFn(getIntegrationStatus);
  const status = useQuery({ queryKey: ["integration-status"], queryFn: () => fetchStatus() });
  return (
    <Panel>
      <PanelHeader title="Integrations" description="Secret keys are stored securely and are never shown here." />
      {status.isPending ? (
        <RowsSkeleton rows={3} />
      ) : status.isError ? (
        <LoadError message="We couldn't check the integration status." />
      ) : (
        <div className="divide-y">
          <StatusRow
            ok={status.data.flutterwaveKey}
            label="Flutterwave payments"
            detail={
              status.data.flutterwaveKey
                ? "Clients can pay from their delivery page."
                : "Clients see a notice that online payment isn't available yet. Add your Flutterwave secret key to switch it on."
            }
          />
          <StatusRow
            ok={status.data.flutterwaveWebhook}
            label="Flutterwave webhook"
            detail={
              status.data.flutterwaveWebhook
                ? "Flutterwave notifies Rexolve Drop of payments, signed with your secret hash."
                : "Add the secret hash and paste the address below into Flutterwave → Settings → Webhooks."
            }
          />
          <div className="px-5 py-3.5">
            <Label htmlFor="webhook-url">Webhook address (works once the app is published)</Label>
            <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <Input id="webhook-url" readOnly value={FLUTTERWAVE_WEBHOOK_URL} className="font-mono text-xs" />
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  void navigator.clipboard.writeText(FLUTTERWAVE_WEBHOOK_URL).then(
                    () => toast.success("Address copied"),
                    () => toast.error("Copy isn't available here."),
                  )
                }
              >
                <Copy />
                Copy
              </Button>
            </div>
          </div>
          <StatusRow
            ok={status.data.email}
            label="Email notifications"
            detail="No email sending is set up yet, so no emails are sent to you or to clients."
          />
        </div>
      )}
    </Panel>
  );
}

function Administrators() {
  const queryClient = useQueryClient();
  const fetchAdmins = useServerFn(listAdmins);
  const createAdmin = useServerFn(addAdmin);
  const admins = useQuery({ queryKey: ["admins"], queryFn: () => fetchAdmins() });
  const [form, setForm] = useState({ fullName: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);

  const add = useMutation({
    mutationFn: async () => {
      if (!form.fullName.trim()) throw new Error("Enter the administrator's name");
      if (!z.string().trim().email().safeParse(form.email).success) throw new Error("Enter a valid email address");
      const pw = newPassword.safeParse(form.password);
      if (!pw.success) throw new Error(`Temporary password: ${pw.error.issues[0]?.message ?? "too weak"}`);
      const result = await createAdmin({ data: form });
      if (!result.ok) throw new Error(result.error);
    },
    onSuccess: async () => {
      setError(null);
      setForm({ fullName: "", email: "", password: "" });
      await queryClient.invalidateQueries({ queryKey: ["admins"] });
      toast.success("Administrator added. Share the temporary password with them privately.");
    },
    onError: (e) => setError(e.message),
  });

  return (
    <Panel>
      <PanelHeader
        title="Administrators"
        description="There is no public sign-up. Only an existing administrator can add another."
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="/admin/change-password">Change my password</Link>
          </Button>
        }
      />
      {admins.isPending ? (
        <RowsSkeleton rows={2} />
      ) : admins.isError ? (
        <LoadError message="We couldn't load administrators." />
      ) : (
        <ul className="divide-y">
          {admins.data.map((a) => (
            <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{a.full_name || a.email}</p>
                <p className="truncate text-xs text-muted-foreground">{a.email}</p>
              </div>
              <p className="text-xs text-muted-foreground">
                {a.must_change_password ? "Temporary password" : `Added ${formatDate(a.created_at)}`}
              </p>
            </li>
          ))}
        </ul>
      )}
      <form
        className="grid gap-3 border-t p-5 sm:grid-cols-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="admin-name">Name</Label>
          <Input id="admin-name" value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="admin-email">Email</Label>
          <Input id="admin-email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="admin-password">Temporary password</Label>
          <Input
            id="admin-password"
            type="text"
            autoComplete="off"
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          />
        </div>
        {error ? (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-3">
            {error}
          </p>
        ) : null}
        <div className="sm:col-span-3">
          <Button type="submit" variant="outline" disabled={add.isPending}>
            {add.isPending ? <Loader2 className="animate-spin" /> : <UserPlus />}
            Add administrator
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">They'll be asked to choose their own password the first time they sign in.</p>
        </div>
      </form>
    </Panel>
  );
}
