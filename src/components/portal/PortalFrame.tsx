import { ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";

export function PortalFrame({
  hero,
  children,
  footer,
}: {
  hero?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="bg-ink text-ink-foreground">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-5">
          <Logo className="h-8" />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-ink-border px-3 py-1 text-xs font-medium text-ink-foreground">
            <ShieldCheck className="size-3.5" />
            Secure delivery
          </span>
        </header>
        {hero ? <div className="mx-auto w-full max-w-5xl px-5 pt-6 pb-10">{hero}</div> : null}
      </div>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8">{children}</main>
      <footer className="mx-auto w-full max-w-5xl px-5 py-6 text-xs text-muted-foreground">
        {footer ?? "Rexolve Drop · Your project. Delivered securely."}
      </footer>
    </div>
  );
}

export function PortalMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto max-w-md rounded-xl border bg-card p-8 text-center shadow-card">
      <h1 className="text-xl font-semibold text-foreground">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}
