import type { RequestStatus } from "@/generated/prisma/enums";
import { STATUS_LABELS, STATUS_TONES, toApplicantView, type StatusTone } from "@/lib/workflow/status";
import { cn } from "@/lib/cn";

const toneClasses: Record<StatusTone, string> = {
  neutral: "bg-ink-100 text-ink-700 ring-ink-200",
  info: "bg-sky-50 text-sky-800 ring-sky-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  progress: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  success: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  danger: "bg-red-50 text-red-800 ring-red-200",
  primary: "bg-brand-50 text-brand-800 ring-brand-200",
};
const dotClasses: Record<StatusTone, string> = {
  neutral: "bg-ink-400",
  info: "bg-sky-500",
  warning: "bg-amber-500",
  progress: "bg-indigo-500",
  success: "bg-emerald-500",
  danger: "bg-red-500",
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
