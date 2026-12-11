import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { AuthLayout } from "@/components/brand/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { newPassword } from "@/lib/password";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — Rexolve Drop" },
      { name: "description", content: "Set a new password for your Rexolve Drop administrator account." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Choose a new password — Rexolve Drop" },
      { property: "og:description", content: "Set a new password for your Rexolve Drop administrator account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<"checking" | "ok" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const isRecovery = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (session && isRecovery)) setReady("ok");
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      setReady((current) => (current === "ok" ? "ok" : s.session ? "ok" : "invalid"));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = newPassword.safeParse(password);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Choose a stronger password");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match");
      return;
    }
    setBusy(true);
    const { data, error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError || !data.user) {
      setBusy(false);
      setError(updateError?.message ?? "We couldn't update your password.");
      return;
    }
    await supabase.from("profiles").update({ must_change_password: false }).eq("id", data.user.id);
    await navigate({ to: "/admin", replace: true });
  }

  return (
    <AuthLayout title="Choose a new password" subtitle="Pick something long that you don't use anywhere else.">
      {ready === "checking" ? (
        <Loader2 className="animate-spin text-muted-foreground" />
      ) : ready === "invalid" ? (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          This reset link is invalid or has expired. Request a new one from the sign-in page.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {error ? (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : null}
            Save new password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
