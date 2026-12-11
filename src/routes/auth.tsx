import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { AuthLayout } from "@/components/brand/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Administrator sign in — Rexolve Drop" },
      { name: "description", content: "Sign in to the Rexolve Drop administration console." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Administrator sign in — Rexolve Drop" },
      { property: "og:description", content: "Sign in to the Rexolve Drop administration console." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const credentials = z.object({
  email: z.string().trim().email("Enter a valid email address").max(255),
  password: z.string().min(1, "Enter your password").max(128),
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/admin", replace: true });
    });
  }, [navigate]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = credentials.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details");
      return;
    }
    setBusy(true);
    const { data, error: signInError } = await supabase.auth.signInWithPassword(parsed.data);
    if (signInError || !data.user) {
      setBusy(false);
      setError("That email and password don't match an administrator account.");
      return;
    }
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
    if (isAdmin !== true) {
      await supabase.auth.signOut();
      setBusy(false);
      setError("This account is not authorised to use the console.");
      return;
    }
    await navigate({ to: "/admin", replace: true });
  }

  async function sendReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const parsed = z.string().trim().email().safeParse(email);
    if (!parsed.success) {
      setError("Enter a valid email address");
      return;
    }
    setBusy(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (resetError) {
      setError("We couldn't send the reset email. Please try again shortly.");
      return;
    }
    setNotice("If that address belongs to an administrator, a reset link is on its way.");
  }

  return (
    <AuthLayout
      title={mode === "signin" ? "Administrator sign in" : "Reset your password"}
      subtitle={
        mode === "signin"
          ? "Use the account issued to you by Rexolve Drop."
          : "We'll email you a link to choose a new password."
      }
    >
      <form onSubmit={mode === "signin" ? signIn : sendReset} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {mode === "signin" ? (
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="rounded-md bg-success-soft px-3 py-2 text-sm text-success">
            {notice}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : null}
          {mode === "signin" ? "Sign in" : "Send reset link"}
        </Button>
      </form>
      <button
        type="button"
        className="mt-5 text-sm font-medium text-primary underline-offset-4 hover:underline"
        onClick={() => {
          setMode(mode === "signin" ? "forgot" : "signin");
          setError(null);
          setNotice(null);
        }}
      >
        {mode === "signin" ? "Forgot your password?" : "Back to sign in"}
      </button>
    </AuthLayout>
  );
}
