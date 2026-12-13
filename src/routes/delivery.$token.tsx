import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  Loader2,
  Lock,
  LockOpen,
  Package,
  PlayCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { PortalFrame, PortalMessage } from "@/components/portal/PortalFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { buildCertificatePdf } from "@/lib/certificate-pdf";
import { fileTypeLabel, formatBytes, formatDate, formatMoney } from "@/lib/format";
import { getDelivery, getDownloadUrl, initiatePayment, issueCertificate, verifyPayment } from "@/lib/portal.functions";
import type { PortalDelivery } from "@/lib/portal.server";
import { FILE_CATEGORIES } from "@/lib/types";
import { downloadBlob, startDownload } from "@/lib/upload";

export const Route = createFileRoute("/delivery/$token")({
  validateSearch: z.object({ tx_ref: z.string().optional(), status: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Your project delivery — Rexolve Drop" },
      { name: "description", content: "A private project delivery page on Rexolve Drop." },
      { name: "robots", content: "noindex, nofollow" },
      // Keeps the private link out of the address other sites (such as the payment page) can see.
      { name: "referrer", content: "no-referrer" },
      { property: "og:title", content: "Your project delivery — Rexolve Drop" },
      { property: "og:description", content: "A private project delivery page on Rexolve Drop." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DeliveryPage,
});

type Delivery = Extract<PortalDelivery, { state: "ok" }>;
type PayState = "idle" | "confirming" | "confirmed" | "failed" | "cancelled" | "timeout";

function DeliveryPage() {
  const { token } = Route.useParams();
  const { tx_ref: txRef, status: returnStatus } = Route.useSearch();
  const queryClient = useQueryClient();
  const fetchDelivery = useServerFn(getDelivery);
  const verify = useServerFn(verifyPayment);
  const tracked = useRef(false);
  const [payState, setPayState] = useState<PayState>(txRef ? "confirming" : "idle");

  const delivery = useQuery({
    queryKey: ["delivery", token],
    queryFn: async () => {
      const track = !tracked.current;
      tracked.current = true;
      return fetchDelivery({ data: { token, track } });
    },
    retry: 1,
  });

  // After returning from checkout, ask the server (which asks Flutterwave) until it's settled.
  useEffect(() => {
    if (!txRef) return;
    let stopped = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      attempts++;
      try {
        const result = await verify({ data: { token, txRef, cancelled: returnStatus === "cancelled" } });
        if (stopped) return;
        if (result.status === "successful") {
          setPayState("confirmed");
          await queryClient.invalidateQueries({ queryKey: ["delivery", token] });
          return;
        }
        if (result.status === "failed" || result.status === "cancelled") {
          setPayState(result.status);
          return;
        }
      } catch {
        // keep trying; a single failed check shouldn't end the wait
      }
      if (stopped) return;
      if (attempts >= 30) return setPayState("timeout");
      timer = setTimeout(() => void tick(), 4000);
    };
    void tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [txRef, returnStatus, token, verify, queryClient]);

  if (delivery.isPending) {
    return (
      <PortalFrame hero={<Skeleton className="h-20 w-full max-w-lg bg-ink-raised" />}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-4">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
          <Skeleton className="h-72 w-full" />
        </div>
      </PortalFrame>
    );
  }
  if (delivery.isError) {
    return (
      <PortalFrame>
        <PortalMessage title="We couldn't load this delivery" body="Please check your connection and reload the page." />
      </PortalFrame>
    );
  }
  if (delivery.data.state === "unavailable") {
    const copy = {
      invalid: ["This link isn't valid", "Check that you opened the full link from your handover message."],
      revoked: ["This link is no longer active", "Access to this delivery was withdrawn. Contact your project manager for a new link."],
      expired: ["This link has expired", "Contact your project manager for a new delivery link."],
      unavailable: ["This delivery isn't available yet", "Your project is still being prepared. Please try again later."],
    } as const;
    const [title, body] = copy[delivery.data.reason];
    return (
      <PortalFrame>
        <PortalMessage title={title} body={body} />
      </PortalFrame>
    );
  }
  return <DeliveryView token={token} d={delivery.data} payState={payState} />;
}

function DeliveryView({ token, d, payState }: { token: string; d: Delivery; payState: PayState }) {
  const { project } = d;
  return (
    <PortalFrame
      hero={
        <div>
          <p className="font-mono text-xs tracking-wider text-ink-muted">{project.reference}</p>
          <h1 className="mt-2 text-3xl leading-tight font-semibold text-balance sm:text-4xl">{project.name}</h1>
          <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3 text-sm">
            {project.clientOrganization || project.clientName ? (
              <div>
                <dt className="text-xs text-ink-muted">Prepared for</dt>
                <dd className="font-medium">{project.clientOrganization ?? project.clientName}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs text-ink-muted">Delivery date</dt>
              <dd className="font-medium">{formatDate(project.deliveryDate)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Status</dt>
              <dd className="font-medium">
                {d.unlocked ? (project.status === "delivered" ? "Delivered" : "Ready to download") : "Awaiting payment"}
              </dd>
            </div>
          </dl>
        </div>
      }
      footer={
        <>
          {d.brand.productName} · {d.brand.tagline}
          {d.brand.supportEmail ? (
            <>
              {" · "}Need help?{" "}
              <a className="underline" href={`mailto:${d.brand.supportEmail}`}>
                {d.brand.supportEmail}
              </a>
            </>
          ) : null}
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="order-2 min-w-0 space-y-6 lg:order-1">
          {project.description ? (
            <section className="rounded-xl border bg-card p-5 shadow-card">
              <h2 className="text-sm font-semibold">About this project</h2>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{project.description}</p>
            </section>
          ) : null}
          <PreviewSection d={d} />
          <FilesSection token={token} d={d} />
          {d.unlocked && project.deliveryInstructions ? (
            <section className="rounded-xl border bg-card p-5 shadow-card">
              <h2 className="text-sm font-semibold">Delivery instructions</h2>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                {project.deliveryInstructions}
              </p>
            </section>
          ) : null}
          {d.unlocked ? <CertificateSection token={token} d={d} /> : null}
        </div>

        <aside className="order-1 lg:sticky lg:top-6 lg:order-2">
          <PaymentCard token={token} d={d} payState={payState} />
        </aside>
      </div>
    </PortalFrame>
  );
}

function embedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}`;
    if (host === "youtube.com" && u.searchParams.get("v")) {
      return `https://www.youtube-nocookie.com/embed/${u.searchParams.get("v")}`;
    }
    if (host === "vimeo.com" && /^\/\d+/.test(u.pathname)) return `https://player.vimeo.com/video${u.pathname}`;
    if (host === "loom.com" && u.pathname.startsWith("/share/")) return `https://www.loom.com/embed/${u.pathname.slice(7)}`;
  } catch {
    return null;
  }
  return null;
}

function PreviewSection({ d }: { d: Delivery }) {
  const { previewUrl, videoUrl } = d.project;
  const [active, setActive] = useState(0);
  if (d.previews.length === 0 && !previewUrl && !videoUrl) return null;
  const current = d.previews[active] ?? d.previews[0];
  const embed = videoUrl ? embedUrl(videoUrl) : null;
  return (
    <section className="rounded-xl border bg-card p-5 shadow-card">
      <h2 className="text-sm font-semibold">Project preview</h2>
      {current ? (
        <figure className="mt-3">
          <div className="aspect-video overflow-hidden rounded-lg bg-muted">
            {current.kind === "video" ? (
              <video key={current.id} src={current.url} controls preload="metadata" className="size-full object-contain" />
            ) : (
              <img src={current.url} alt={current.caption ?? `${d.project.name} screenshot`} className="size-full object-contain" />
            )}
          </div>
          {current.caption ? <figcaption className="mt-2 text-xs text-muted-foreground">{current.caption}</figcaption> : null}
        </figure>
      ) : null}
      {d.previews.length > 1 ? (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {d.previews.map((p, i) => (
            <li key={p.id} className="shrink-0">
              <button
                type="button"
                aria-label={`Show preview ${i + 1}`}
                aria-pressed={i === active}
                onClick={() => setActive(i)}
                className={`flex h-14 w-24 items-center justify-center overflow-hidden rounded-md border-2 bg-muted ${
                  i === active ? "border-primary" : "border-transparent"
                }`}
              >
                {p.kind === "video" ? (
                  <PlayCircle className="size-5 text-muted-foreground" />
                ) : (
                  <img src={p.url} alt="" loading="lazy" className="size-full object-cover" />
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {embed ? (
        <div className="mt-4 aspect-video overflow-hidden rounded-lg bg-muted">
          <iframe
            src={embed}
            title="Project demonstration video"
            loading="lazy"
            allow="fullscreen; picture-in-picture"
            className="size-full"
          />
        </div>
      ) : null}
      {(videoUrl && !embed) || previewUrl ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {videoUrl && !embed ? (
            <Button variant="outline" asChild>
              <a href={videoUrl} target="_blank" rel="noreferrer noopener">
                <PlayCircle />
                Watch the demonstration
              </a>
            </Button>
          ) : null}
          {previewUrl ? (
            <Button variant="outline" asChild>
              <a href={previewUrl} target="_blank" rel="noreferrer noopener">
                <ExternalLink />
                Open live preview
              </a>
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function PaymentCard({ token, d, payState }: { token: string; d: Delivery; payState: PayState }) {
  const { payment, project } = d;
  const start = useServerFn(initiatePayment);
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const pay = useMutation({
    mutationFn: async () => {
      const input: { token: string; amount?: number; email?: string } = { token };
      if (payment.allowPartial && amount.trim() !== "") {
        const value = Number(amount);
        if (!Number.isFinite(value) || value <= 0) throw new Error("Enter a valid amount.");
        input.amount = value;
      }
      if (!project.hasClientEmail) {
        const parsed = z.string().trim().email().safeParse(email);
        if (!parsed.success) throw new Error("Enter your email address for the receipt.");
        input.email = parsed.data;
      }
      const result = await start({ data: input });
      if (!result.ok) throw new Error(result.error);
      return result;
    },
    onSuccess: (result) => {
      // Lets the return page find its way back here without the private link leaving this browser.
      window.sessionStorage.setItem(`rxd:pay:${result.txRef}`, token);
      window.location.assign(result.link);
    },
    onError: (e) => setError(e.message),
  });

  const rows = [
    ["Total project cost", formatMoney(payment.total, payment.currency)],
    ["Amount already paid", formatMoney(payment.paid, payment.currency)],
  ] as const;

  return (
    <section className="rounded-xl border bg-card shadow-card" aria-label="Payment">
      <div className="p-5">
        <h2 className="text-sm font-semibold">Payment</h2>
        <dl className="mt-3 space-y-2 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 rounded-lg bg-muted px-4 py-3">
          <p className="text-xs font-medium text-muted-foreground">Outstanding balance</p>
          <p
            className="mt-0.5 text-2xl font-semibold text-foreground"
            style={{ fontFamily: "var(--font-display)" }}
            data-testid="portal-outstanding"
          >
            {formatMoney(payment.outstanding, payment.currency)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {payment.status === "paid" ? "Fully paid" : payment.status === "partial" ? "Part paid" : "Unpaid"}
          </p>
        </div>
      </div>

      <div className="border-t p-5">
        {payState === "confirming" ? (
          <div className="flex gap-3 text-sm" role="status">
            <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" />
            <p>
              <span className="font-semibold">Confirming your payment…</span>
              <br />
              <span className="text-muted-foreground">This usually takes a few seconds. You don't need to refresh.</span>
            </p>
          </div>
        ) : d.unlocked ? (
          <div className="flex gap-3 text-sm" role="status">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
            <p>
              <span className="font-semibold">
                {payment.required && payment.total > 0 ? "Payment confirmed. Your project is ready." : "Your project is ready."}
              </span>
              <br />
              <span className="text-muted-foreground">Your files are unlocked and ready to download.</span>
            </p>
          </div>
        ) : (
          <div>
            <p className="text-sm font-semibold">Your project is ready for delivery.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Complete your outstanding payment to unlock your project files.
            </p>
            {payState === "confirmed" ? (
              <p className="mt-3 rounded-md bg-success-soft px-3 py-2 text-sm text-success">
                Payment received. The remaining balance is shown above.
              </p>
            ) : null}
            {payState === "failed" ? (
              <p role="alert" className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                That payment didn't go through. You can try again.
              </p>
            ) : null}
            {payState === "cancelled" ? (
              <p className="mt-3 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">Payment cancelled.</p>
            ) : null}
            {payState === "timeout" ? (
              <p className="mt-3 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
                We haven't received confirmation yet. If you completed the payment, reload this page in a minute.
              </p>
            ) : null}

            {payment.onlineEnabled ? (
              <form
                className="mt-4 space-y-3"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  setError(null);
                  pay.mutate();
                }}
              >
                {payment.allowPartial ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="pay-amount">Amount to pay now ({payment.currency})</Label>
                    <Input
                      id="pay-amount"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      placeholder={String(payment.outstanding)}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Leave empty to pay the full balance.
                      {payment.minPartial ? ` Minimum ${formatMoney(payment.minPartial, payment.currency)}.` : ""} Files unlock
                      when the balance reaches zero.
                    </p>
                  </div>
                ) : null}
                {!project.hasClientEmail ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="pay-email">Email for your receipt</Label>
                    <Input id="pay-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                ) : null}
                {error ? (
                  <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
                <Button
                  type="submit"
                  size="lg"
                  className="w-full bg-brand-gradient px-4 font-semibold tracking-wide uppercase"
                  disabled={pay.isPending || pay.isSuccess}
                >
                  {pay.isPending || pay.isSuccess ? <Loader2 className="animate-spin" /> : <LockOpen />}
                  Pay &amp; Unlock Project
                </Button>
                <p className="text-center text-xs text-muted-foreground">Secure checkout by Flutterwave</p>
              </form>
            ) : (
              <p className="mt-4 rounded-md bg-warning-soft px-3 py-2.5 text-sm text-warning">
                Online payment isn't available yet. Please contact{" "}
                {d.brand.supportEmail ? (
                  <a className="font-semibold underline" href={`mailto:${d.brand.supportEmail}`}>
                    {d.brand.supportEmail}
                  </a>
                ) : (
                  "your project manager"
                )}{" "}
                to arrange payment. Your files unlock here as soon as it's recorded.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

type FileState = "idle" | "preparing" | "started" | "error";

function FilesSection({ token, d }: { token: string; d: Delivery }) {
  const queryClient = useQueryClient();
  const getUrl = useServerFn(getDownloadUrl);
  const [states, setStates] = useState<Record<string, FileState>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);

  async function download(fileId: string): Promise<boolean> {
    setStates((s) => ({ ...s, [fileId]: "preparing" }));
    try {
      const result = await getUrl({ data: { token, fileId } });
      if (!result.ok) {
        setStates((s) => ({ ...s, [fileId]: "error" }));
        setMessage(result.error);
        void queryClient.invalidateQueries({ queryKey: ["delivery", token] });
        return false;
      }
      startDownload(result.url);
      setStates((s) => ({ ...s, [fileId]: "started" }));
      return true;
    } catch {
      setStates((s) => ({ ...s, [fileId]: "error" }));
      setMessage("We couldn't prepare that download. Please try again.");
      return false;
    }
  }

  async function downloadAll() {
    setMessage(null);
    setBulk({ done: 0, total: d.files.length });
    for (const [i, f] of d.files.entries()) {
      await download(f.id);
      setBulk({ done: i + 1, total: d.files.length });
      // Browsers drop downloads that start in the same instant.
      await new Promise((r) => setTimeout(r, 1200));
    }
    setBulk(null);
  }

  const totalSize = d.files.reduce((sum, f) => sum + f.sizeBytes, 0);

  return (
    <section className="rounded-xl border bg-card shadow-card">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b p-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">Deliverables</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {d.files.length} file{d.files.length === 1 ? "" : "s"} · {formatBytes(totalSize)}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
            d.unlocked ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"
          }`}
        >
          {d.unlocked ? <LockOpen className="size-3.5" /> : <Lock className="size-3.5" />}
          {d.unlocked ? "Unlocked" : "Locked"}
        </span>
      </div>

      {d.unlocked && d.files.length > 1 ? (
        <div className="border-b bg-muted/40 px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Complete project package</p>
              <p className="text-xs text-muted-foreground">
                {bulk
                  ? `Starting download ${Math.min(bulk.done + 1, bulk.total)} of ${bulk.total}…`
                  : "Downloads every file below, one after another. Your browser may ask to allow multiple downloads."}
              </p>
            </div>
            <Button onClick={() => void downloadAll()} disabled={bulk !== null}>
              {bulk ? <Loader2 className="animate-spin" /> : <Package />}
              Download all files
            </Button>
          </div>
          {bulk ? (
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(bulk.done / bulk.total) * 100}%` }} />
            </div>
          ) : null}
        </div>
      ) : null}

      {message ? (
        <p role="alert" className="mx-5 mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {message}
        </p>
      ) : null}

      {d.files.length === 0 ? (
        <p className="p-5 text-sm text-muted-foreground">No files have been added to this delivery yet.</p>
      ) : (
        <div className="space-y-5 p-5">
          {FILE_CATEGORIES.map((group) => {
            const files = d.files.filter((f) => f.category === group.value);
            if (files.length === 0) return null;
            return (
              <div key={group.value}>
                <h3 className="font-mono text-xs tracking-wider text-muted-foreground uppercase">{group.label}</h3>
                <ul className="mt-2 space-y-2">
                  {files.map((f) => {
                    const state = states[f.id] ?? "idle";
                    const Icon = group.value === "documentation" ? FileText : FileArchive;
                    return (
                      <li
                        key={f.id}
                        className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-lg border p-3.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center"
                      >
                        <div
                          className={`flex size-10 items-center justify-center rounded-lg ${
                            d.unlocked ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
                          }`}
                        >
                          <Icon className="size-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">{f.name}</p>
                          {f.description ? <p className="text-xs text-muted-foreground">{f.description}</p> : null}
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {fileTypeLabel(f.name, f.mimeType)} · {formatBytes(f.sizeBytes)}
                          </p>
                        </div>
                        <div className="col-span-2 sm:col-span-1">
                          {d.unlocked ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-full sm:w-auto"
                              disabled={state === "preparing"}
                              aria-label={`Download ${f.name}`}
                              onClick={() => {
                                setMessage(null);
                                void download(f.id);
                              }}
                            >
                              {state === "preparing" ? (
                                <>
                                  <Loader2 className="animate-spin" /> Preparing…
                                </>
                              ) : state === "started" ? (
                                <>
                                  <CheckCircle2 className="text-success" /> Download started
                                </>
                              ) : (
                                <>
                                  <Download /> Download
                                </>
                              )}
                            </Button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                              <Lock className="size-3.5" />
                              Unlocks after payment
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function CertificateSection({ token, d }: { token: string; d: Delivery }) {
  const queryClient = useQueryClient();
  const issue = useServerFn(issueCertificate);
  const [error, setError] = useState<string | null>(null);

  const download = useMutation({
    mutationFn: async () => {
      let cert = d.certificate;
      if (!cert) {
        const result = await issue({ data: { token } });
        if (!result.ok) throw new Error(result.error);
        cert = result.certificate;
        void queryClient.invalidateQueries({ queryKey: ["delivery", token] });
      }
      const blob = await buildCertificatePdf(cert);
      downloadBlob(blob, `${cert.snapshot.reference}-delivery-certificate.pdf`);
    },
    onMutate: () => setError(null),
    onError: (e) => setError(e.message || "We couldn't create your certificate. Please try again."),
  });

  return (
    <section className="grid gap-4 rounded-xl border bg-card p-5 shadow-card sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Award className="size-4 text-primary" />
          Delivery certificate
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {d.certificate
            ? `Issued ${formatDate(d.certificate.issuedAt)} · Verification code ${d.certificate.verificationCode}`
            : "A record that this project was delivered to you, with a verification code."}
        </p>
        {error ? (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
        {download.isPending ? <Loader2 className="animate-spin" /> : <Download />}
        {d.certificate ? "Download certificate (PDF)" : "Get certificate (PDF)"}
      </Button>
    </section>
  );
}
