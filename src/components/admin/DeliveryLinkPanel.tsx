import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Ban, Copy, Download, ExternalLink, Link2, Loader2, RefreshCw, Share2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, LoadError, Panel, PanelHeader, RowsSkeleton } from "@/components/admin/page";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { generateDeliveryLink, getDeliveryLink, revokeDeliveryLink } from "@/lib/admin.functions";
import { settingsQuery } from "@/lib/admin-data";
import { createPublicDeliveryUrl, isValidPublicDeliveryOrigin } from "@/lib/delivery-url";
import { formatDateTime } from "@/lib/format";
import type { Project } from "@/lib/types";

const EXPIRY = [
  { value: "default", label: "Use default from settings" },
  { value: "never", label: "Never expires" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
];

export function DeliveryLinkPanel({ project }: { project: Project }) {
  const queryClient = useQueryClient();
  const fetchLink = useServerFn(getDeliveryLink);
  const generate = useServerFn(generateDeliveryLink);
  const revoke = useServerFn(revokeDeliveryLink);
  const settings = useQuery(settingsQuery);
  const [expiry, setExpiry] = useState("default");
  const [qr, setQr] = useState<string | null>(null);

  const key = ["projects", project.id, "link"];
  const link = useQuery({
    queryKey: key,
    queryFn: () => fetchLink({ data: { projectId: project.id } }),
  });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: key });
    await queryClient.invalidateQueries({ queryKey: ["deliveries"] });
    await queryClient.invalidateQueries({ queryKey: ["projects", project.id, "activity"] });
  };

  const generateMutation = useMutation({
    mutationFn: () => {
      const days =
        expiry === "default"
          ? (settings.data?.default_link_expiry_days ?? null)
          : expiry === "never"
            ? null
            : Number(expiry);
      return generate({ data: { projectId: project.id, expiryDays: days } });
    },
    onSuccess: async (result) => {
      await refresh();
      if (result.activityWarning) toast.error(result.activityWarning);
      else toast.success("Delivery link ready");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "We couldn't create the link. Please try again."),
  });
  const revokeMutation = useMutation({
    mutationFn: () => revoke({ data: { projectId: project.id } }),
    onSuccess: async (result) => {
      await refresh();
      if (result.activityWarning) toast.error(result.activityWarning);
      else toast.success("Link revoked. It no longer opens.");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "We couldn't revoke the link. Please try again."),
  });

  const active = link.data?.active ?? null;
  const configuredAppUrl = import.meta.env["VITE_APP_URL"]?.trim();
  const url = active ? createPublicDeliveryUrl(active.token, configuredAppUrl) : null;
  const canCreatePublicUrl = isValidPublicDeliveryOrigin(configuredAppUrl);

  useEffect(() => {
    let cancelled = false;
    setQr(null);
    if (!url) return;
    void import("qrcode").then((QRCode) =>
      QRCode.toDataURL(url, { width: 640, margin: 2, errorCorrectionLevel: "M" }).then(
        (dataUrl) => {
          if (!cancelled) setQr(dataUrl);
        },
      ),
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Copy isn't available here. Select the link and copy it manually.");
    }
  }

  async function share() {
    if (!url) return;
    const text = `Your project "${project.name}" is ready. Open your private delivery page:`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `${project.name} — Rexolve Drop`, text, url });
      } catch {
        // the share sheet was dismissed
      }
      return;
    }
    const mailto = `mailto:${project.client_email ?? ""}?subject=${encodeURIComponent(
      `Your project is ready: ${project.name}`,
    )}&body=${encodeURIComponent(`${text}\n\n${url}`)}`;
    window.location.href = mailto;
  }

  const expirySelect = (
    <div className="space-y-1.5">
      <Label htmlFor="expiry">Link expiry</Label>
      <Select value={expiry} onValueChange={setExpiry}>
        <SelectTrigger id="expiry" className="w-full sm:w-64">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {EXPIRY.map((e) => (
            <SelectItem key={e.value} value={e.value}>
              {e.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <Panel>
      <PanelHeader
        title="Client delivery link"
        description="One private link per project. Anyone with it can view the delivery page, so share it only with the client."
      />
      {link.isPending ? (
        <RowsSkeleton rows={3} />
      ) : link.isError ? (
        <LoadError message="We couldn't load the delivery link." />
      ) : !active ? (
        <div>
          <EmptyState
            icon={Link2}
            title="No active link"
            description={
              canCreatePublicUrl
                ? "Generate a private link and QR code to send to your client."
                : "Set VITE_APP_URL to the production app origin before generating a delivery link."
            }
          />
          <div className="flex flex-col items-center gap-4 border-t px-5 py-5 sm:flex-row sm:items-end sm:justify-center">
            {expirySelect}
            <Button
              onClick={() => generateMutation.mutate()}
              disabled={!canCreatePublicUrl || generateMutation.isPending}
            >
              {generateMutation.isPending ? <Loader2 className="animate-spin" /> : <Link2 />}
              Generate delivery link
            </Button>
          </div>
        </div>
      ) : !url ? (
        <p role="alert" className="p-5 text-sm text-destructive">
          Set VITE_APP_URL to the production app origin before displaying or sharing delivery links.
        </p>
      ) : (
        <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_14rem]">
          <div className="min-w-0 space-y-4">
            {project.status === "draft" ? (
              <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
                This project is still a draft. The link will show "not available" until you mark the
                project ready.
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="delivery-url">Private link</Label>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <Input
                  id="delivery-url"
                  readOnly
                  value={url}
                  className="font-mono text-xs"
                  onFocus={(e) => e.target.select()}
                />
                <Button variant="outline" onClick={() => void copy()}>
                  <Copy />
                  Copy link
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void share()}>
                <Share2 />
                Share
              </Button>
              <Button variant="outline" asChild>
                <a href={url} target="_blank" rel="noreferrer">
                  <ExternalLink />
                  Preview client page
                </a>
              </Button>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg bg-muted px-4 py-3 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-muted-foreground">Created</dt>
                <dd className="font-medium">{formatDateTime(active.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Expires</dt>
                <dd className="font-medium">
                  {active.expiresAt ? formatDateTime(active.expiresAt) : "Never"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Times opened</dt>
                <dd className="font-medium">{active.accessCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Last opened</dt>
                <dd className="font-medium">
                  {active.lastAccessedAt ? formatDateTime(active.lastAccessedAt) : "Not yet"}
                </dd>
              </div>
            </dl>
            <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-end">
              {expirySelect}
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" disabled={generateMutation.isPending}>
                    <RefreshCw />
                    Regenerate
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Regenerate this link?</AlertDialogTitle>
                    <AlertDialogDescription>
                      The current link and QR code stop working immediately. You'll need to send the
                      client the new one.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep current link</AlertDialogCancel>
                    <AlertDialogAction onClick={() => generateMutation.mutate()}>
                      Regenerate link
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="outline"
                    className="text-destructive"
                    disabled={revokeMutation.isPending}
                  >
                    <Ban />
                    Revoke access
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Revoke client access?</AlertDialogTitle>
                    <AlertDialogDescription>
                      The client will no longer be able to open the delivery page or download files
                      until you generate a new link.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => revokeMutation.mutate()}>
                      Revoke access
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
          <div className="flex flex-col items-center gap-3">
            <div className="flex aspect-square w-full max-w-56 items-center justify-center rounded-lg border bg-card p-2">
              {qr ? (
                <img src={qr} alt="QR code for the client delivery page" className="size-full" />
              ) : (
                <Loader2 className="animate-spin text-muted-foreground" />
              )}
            </div>
            <Button variant="outline" size="sm" asChild={Boolean(qr)} disabled={!qr}>
              {qr ? (
                <a href={qr} download={`${project.reference}-delivery-qr.png`}>
                  <Download />
                  Download QR code
                </a>
              ) : (
                <span>Download QR code</span>
              )}
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
