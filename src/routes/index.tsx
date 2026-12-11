import { createFileRoute, Link } from "@tanstack/react-router";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Rexolve Drop — Your project. Delivered securely." },
      {
        name: "description",
        content: "Rexolve Drop is a private handover platform for completed software projects.",
      },
      { property: "og:title", content: "Rexolve Drop — Your project. Delivered securely." },
      {
        property: "og:description",
        content: "Rexolve Drop is a private handover platform for completed software projects.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="flex min-h-screen flex-col bg-ink text-ink-foreground">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <Logo className="h-9" />
        <Link
          to="/auth"
          className="rounded-md border border-ink-border px-3.5 py-2 text-sm font-medium text-ink-foreground transition-colors hover:bg-ink-raised"
        >
          Administrator sign in
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-16">
        <p className="font-mono text-xs tracking-[0.2em] text-ink-muted uppercase">Private project handover</p>
        <h1 className="mt-5 max-w-2xl text-4xl leading-tight font-semibold text-balance sm:text-5xl">
          Your project. Delivered securely.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted">
          Rexolve Drop is where finished software changes hands. Each delivery lives behind its own private
          link, and the files open the moment the final payment is confirmed.
        </p>

        <div className="mt-12 grid max-w-3xl gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-ink-border bg-ink-raised p-5">
            <LockKeyhole className="size-5 text-ink-foreground" />
            <h2 className="mt-4 text-sm font-semibold">Received a delivery link?</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Open the link or scan the QR code from your handover message. There is nothing to sign up for.
            </p>
          </div>
          <div className="rounded-xl border border-ink-border bg-ink-raised p-5">
            <ShieldCheck className="size-5 text-ink-foreground" />
            <h2 className="mt-4 text-sm font-semibold">Have a delivery certificate?</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              Confirm that a certificate is genuine using its verification code.
            </p>
            <Link to="/verify" className="mt-3 inline-block text-sm font-semibold text-ink-foreground underline underline-offset-4">
              Verify a certificate
            </Link>
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-6 py-6 text-xs text-ink-muted">
        © {new Date().getFullYear()} Rexolve Drop. Access is by private link only.
      </footer>
    </div>
  );
}
