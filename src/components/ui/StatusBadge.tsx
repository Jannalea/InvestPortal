import type { RequestStatus } from "@/generated/prisma/enums";
import { STATUS_LABELS, STATUS_TONES, toApplicantView, type StatusTone } from "@/lib/workflow/status";
import { cn } from "@/lib/cn";

const toneClasses: Record<StatusTone, string> = {
  neutral: "bg-ink-100 text-ink-700 ring-ink-200",
  info: "bg-info-50 text-info-800 ring-info-200",
  warning: "bg-warning-50 text-warning-800 ring-warning-200",
  progress: "bg-progress-50 text-progress-800 ring-progress-200",
  success: "bg-success-50 text-success-800 ring-success-200",
  danger: "bg-danger-50 text-danger-800 ring-danger-200",
  primary: "bg-brand-50 text-brand-800 ring-brand-200",
};
const dotClasses: Record<StatusTone, string> = {
  neutral: "bg-ink-400",
  info: "bg-info-500",
  warning: "bg-warning-500",
  progress: "bg-progress-500",
  success: "bg-success-500",
  danger: "bg-danger-500",
  primary: "bg-brand-600",
};

export function Badge({ tone, children, className }: { tone: StatusTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ring-1 ring-inset", toneClasses[tone], className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", dotClasses[tone])} aria-hidden />
      {children}
    </span>
  );
}

/** Interner Status (Technik, Klinikmanagement, Einkauf) */
export function StatusBadge({ status }: { status: RequestStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}

/** Vereinfachter Status für Antragsteller */
export function ApplicantStatusBadge({ status }: { status: RequestStatus }) {
  const v = toApplicantView(status);
  return <Badge tone={v.tone}>{v.label}</Badge>;
}
