import { Link } from "@tanstack/react-router";
import { Logo } from "@/components/brand/Logo";

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="flex flex-col justify-between bg-ink px-6 py-6 text-ink-foreground lg:px-12 lg:py-10">
        <Link to="/" aria-label="Rexolve Drop home">
          <Logo className="h-9" />
        </Link>
        <div className="hidden lg:block">
          <p className="max-w-sm text-3xl leading-tight font-semibold" style={{ fontFamily: "var(--font-display)" }}>
            Your project. Delivered securely.
          </p>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-muted">
            The private console for preparing deliveries, tracking payments and handing over finished work.
          </p>
        </div>
        <p className="hidden text-xs text-ink-muted lg:block">Authorised administrators only.</p>
      </aside>
      <main className="flex items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
