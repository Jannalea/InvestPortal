"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import { buttonClass } from "./Button";
import { Alert } from "./Card";

type Variant = Parameters<typeof buttonClass>[0];

export function SubmitButton({ children, variant = "primary", size = "md", className, name, value, pendingText, formNoValidate, title, disabled }: { disabled?: boolean; title?: string; children: ReactNode; variant?: Variant; size?: "sm" | "md" | "lg"; className?: string; name?: string; value?: string; pendingText?: string; formNoValidate?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending || disabled} formNoValidate={formNoValidate} title={title} className={buttonClass(variant, size, className)}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

/**
 * Formular mit Server Action und Rückmeldung (Fehler/Erfolg).
 * Alle Prüfungen erfolgen serverseitig; Meldungen erscheinen direkt am Formular.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  onSuccess,
  encType,
}: {
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
  encType?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={ref} action={formAction} className={className} encType={encType}>
      {state && !state.ok && (
        <div className="mb-4">
          <Alert tone="danger">{state.error}</Alert>
        </div>
      )}
      {state?.ok && state.message && (
        <div className="mb-4">
          <Alert tone="success">{state.message}</Alert>
        </div>
      )}
      {children}
    </form>
  );
}
