import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { LoadError, PageHeader, Panel, PanelHeader, RowsSkeleton } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { addAdmin, listAdmins } from "@/lib/admin.functions";
import { settingsQuery } from "@/lib/admin-data";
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
      <PageHeader title="Settings" description="Your account, brand, delivery defaults and who can sign in." />
      {settings.isPending ? (
        <Panel>
          <RowsSkeleton />
        </Panel>
      ) : settings.isError ? (
        <LoadError message="We couldn't load settings. Refresh to try again." />
      ) : (
        <div className="space-y-5">
          <MyAccount />
          <SettingsForm key={settings.data.updated_at} settings={settings.data} />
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
  const [expiry, setExpiry] = useState(settings.default_link_expiry_days ? String(settings.default_link_expiry_days) : "never");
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
          default_link_expiry_days: expiry === "never" ? null : Number(expiry),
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
        <div className="grid gap-4 p-5 sm:grid-cols-2">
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

function MyAccount() {
  const { admin } = Route.useRouteContext();
  if (!admin) return null;
  return <MyAccountForm admin={admin} />;
}

function MyAccountForm({ admin }: { admin: { id: string; email: string } }) {
  const queryClient = useQueryClient();
  const profile = useQuery({
    queryKey: ["my-profile", admin.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("full_name").eq("id", admin.id).maybeSingle();
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const [name, setName] = useState<string | null>(null);
  const value = name ?? profile.data?.full_name ?? "";

  const save = useMutation({
    mutationFn: async () => {
      const next = value.trim();
      if (!next) throw new Error("Enter your name");
      if (next.length > 100) throw new Error("Use at most 100 characters");
      const { error } = await supabase.from("profiles").update({ full_name: next }).eq("id", admin.id);
      if (error) throw new Error("We couldn't save your name.");
    },
    onSuccess: async () => {
      setName(null);
      await queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      await queryClient.invalidateQueries({ queryKey: ["admins"] });
      toast.success("Account updated");
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Panel>
      <PanelHeader title="My account" description="The account you're signed in with." />
      <form
        className="grid gap-4 p-5 sm:grid-cols-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="my-name">Name</Label>
          <Input id="my-name" value={value} disabled={profile.isPending} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Sign-in email</p>
          <p className="flex h-9 items-center truncate text-sm text-muted-foreground">{admin.email}</p>
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" disabled={save.isPending || profile.isPending}>
            {save.isPending ? <Loader2 className="animate-spin" /> : null}
            Save account
          </Button>
          <Button asChild variant="outline">
            <Link to="/admin/change-password">Change password</Link>
          </Button>
        </div>
      </form>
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
            type="password"
            autoComplete="new-password"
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
