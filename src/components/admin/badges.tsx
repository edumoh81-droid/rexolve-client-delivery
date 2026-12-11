import { cn } from "@/lib/utils";
import type { PaymentStatus, PaymentTxStatus, ProjectStatus } from "@/lib/types";

const tone = {
  neutral: "bg-muted text-muted-foreground",
  info: "bg-accent text-accent-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-destructive/10 text-destructive",
} as const;

export function Pill({ children, variant }: { children: React.ReactNode; variant: keyof typeof tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tone[variant],
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </span>
  );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const map = {
    draft: ["Draft", "neutral"],
    ready: ["Ready for client", "info"],
    delivered: ["Delivered", "success"],
    archived: ["Archived", "neutral"],
  } as const;
  const [label, variant] = map[status];
  return <Pill variant={variant}>{label}</Pill>;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const map = {
    unpaid: ["Unpaid", "warning"],
    partial: ["Part paid", "warning"],
    paid: ["Fully paid", "success"],
  } as const;
  const [label, variant] = map[status];
  return <Pill variant={variant}>{label}</Pill>;
}

export function TxStatusBadge({ status }: { status: PaymentTxStatus }) {
  const map = {
    initiated: ["Started", "info"],
    successful: ["Confirmed", "success"],
    failed: ["Failed", "danger"],
    cancelled: ["Cancelled", "neutral"],
  } as const;
  const [label, variant] = map[status];
  return <Pill variant={variant}>{label}</Pill>;
}
