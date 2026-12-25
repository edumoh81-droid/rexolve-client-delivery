import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/admin/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { completePasswordChange } from "@/lib/admin.functions";
import { newPassword } from "@/lib/password";

export const Route = createFileRoute("/_authenticated/admin/change-password")({
  head: () => ({ meta: [{ title: "Change password — Rexolve Drop" }] }),
  component: ChangePasswordPage,
});

function ChangePasswordPage() {
  const { admin } = Route.useRouteContext();
  if (!admin) return null;
  return <ChangePasswordForm admin={admin} />;
}

function ChangePasswordForm({
  admin,
}: {
  admin: { id: string; email: string; mustChangePassword: boolean };
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const completeChange = useServerFn(completePasswordChange);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!current) return setError("Enter your current password");
    const parsed = newPassword.safeParse(password);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Choose a stronger password");
    if (password === current) return setError("The new password must be different from the current one");
    if (password !== confirm) return setError("The two new passwords don't match");
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password, current_password: current });
    if (updateError) {
      setBusy(false);
      return setError(updateError.message);
    }
    try {
      await completeChange();
    } catch {
      setBusy(false);
      return setError("Password changed, but we couldn't finish updating your account. Try again.");
    }
    setBusy(false);
    toast.success("Password changed");
    await router.invalidate();
    await navigate({ to: "/admin", replace: true });
  }

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Change password" description="Keep your administrator account secure." />
      {admin.mustChangePassword ? (
        <div className="mb-5 flex gap-3 rounded-lg border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <p>You're using a temporary password. Choose your own before continuing to the console.</p>
        </div>
      ) : null}
      <Panel className="p-5">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="current">Current password</Label>
            <Input id="current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new">New password</Label>
            <Input id="new" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <p className="text-xs text-muted-foreground">At least 10 characters, with upper and lower case letters and a number.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm">Confirm new password</Label>
            <Input id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {error ? (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : null}
            Save new password
          </Button>
        </form>
      </Panel>
    </div>
  );
}
