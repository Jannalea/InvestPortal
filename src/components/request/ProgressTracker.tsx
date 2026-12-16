import { Check, CirclePause, X } from "lucide-react";
import type { RequestStatus } from "@/generated/prisma/enums";
import { APPLICANT_STEPS, toApplicantView } from "@/lib/workflow/status";
import { cn } from "@/lib/cn";

/** Visuelle Fortschrittsanzeige in fünf Schritten; der aktuelle Schritt ist hervorgehoben. */
export function ProgressTracker({ status, statusBeforeHold }: { status: RequestStatus; statusBeforeHold?: RequestStatus | null }) {
  const view = toApplicantView(status, statusBeforeHold);
  return (
    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-5 sm:gap-0" aria-label="Bearbeitungsfortschritt">
      {APPLICANT_STEPS.map((step, i) => {
        const done = i < view.stepIndex;
        const current = i === view.stepIndex && view.stepIndex < 5;
        const failed = current && view.rejected;
        const paused = current && view.onHold;
        return (
          <li key={step.key} className="relative flex items-center gap-3 sm:flex-col sm:items-center sm:gap-2 sm:text-center" aria-current={current ? "step" : undefined}>
            {i > 0 && <span className={cn("absolute top-5 right-1/2 hidden h-0.5 w-full sm:block", done || current ? "bg-brand-600" : "bg-ink-200")} aria-hidden />}
            <span
              className={cn(
                "relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition",
                done && "border-brand-600 bg-brand-600 text-white",
                current && !failed && !paused && "border-brand-600 bg-white text-brand-700 ring-4 ring-brand-100",
                paused && "border-ink-400 bg-ink-50 text-ink-600 ring-4 ring-ink-100",
                failed && "border-danger-500 bg-danger-50 text-danger-600 ring-4 ring-danger-100",
                !done && !current && "border-ink-200 bg-white text-ink-400",
                view.stepIndex >= 5 && "border-success-600 bg-success-600 text-white",
              )}
            >
              {failed ? <X className="h-5 w-5" /> : paused ? <CirclePause className="h-5 w-5" /> : done || view.stepIndex >= 5 ? <Check className="h-5 w-5" /> : i + 1}
            </span>
            <span className={cn("text-sm leading-snug sm:px-2 sm:text-[13px]", current ? "font-semibold text-ink-900" : done ? "text-ink-700" : "text-ink-400")}>
              {failed ? "Abgelehnt durch die Klinikleitung" : paused ? "Zurückgestellt durch die Klinikleitung" : step.label}
              {current && !failed && !paused && <span className="mt-0.5 block text-xs font-medium text-brand-600 sm:mt-1">Aktueller Schritt</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
