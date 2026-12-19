"use client";

import { useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { ActionResult } from "@/lib/action-result";
import { buttonClass } from "./Button";
import { ActionForm, SubmitButton } from "./forms";

type Variant = Parameters<typeof buttonClass>[0];

/**
 * Bestätigungsdialog mit optionalem Pflicht-Begründungsfeld.
 * Wird für Freigabe, Rückgabe, Ablehnung und andere folgenreiche Aktionen genutzt.
 */
export function ConfirmActionDialog({
  trigger,
  triggerVariant = "primary",
  triggerSize = "md",
  triggerClassName,
  title,
  description,
  confirmLabel,
  confirmVariant = "primary",
  action,
  hidden,
  reasonLabel,
  reasonRequired,
  reasonPlaceholder,
  children,
  wide,
}: {
  trigger: ReactNode;
  triggerVariant?: Variant;
  triggerSize?: "sm" | "md" | "lg";
  triggerClassName?: string;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  confirmVariant?: Variant;
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>;
  hidden: Record<string, string | number>;
  reasonLabel?: string;
  reasonRequired?: boolean;
  reasonPlaceholder?: string;
  children?: ReactNode;
  /** breiterer Dialog, z. B. mit Eingabefeldern */
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState(0);
  const open = () => {
    setKey((k) => k + 1);
    ref.current?.showModal();
  };
  const close = () => ref.current?.close();

  return (
    <>
      <button type="button" onClick={open} className={buttonClass(triggerVariant, triggerSize, triggerClassName)}>
        {trigger}
      </button>
      <dialog ref={ref} className={`m-auto ${wide ? "w-[min(94vw,44rem)]" : "w-[min(92vw,34rem)]"} rounded-2xl p-0 shadow-raised backdrop:bg-ink-900/40 backdrop:backdrop-blur-[2px]`}>
        <div className="flex items-start justify-between border-b border-ink-100 px-6 py-4">
          <h2 className="text-lg font-semibold text-ink-900">{title}</h2>
          <button type="button" onClick={close} className="rounded-lg p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label="Schließen">
            <X className="h-5 w-5" />
          </button>
        </div>
        <ActionForm key={key} action={action} onSuccess={close} className="px-6 py-5">
          {Object.entries(hidden).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          {description && <div className="mb-4 text-sm text-ink-600">{description}</div>}
          {children}
          {reasonLabel && (
            <div className="mb-2">
              <label className="label" htmlFor={`reason-${title}`}>
                {reasonLabel} {reasonRequired && <span className="text-danger-600">*</span>}
              </label>
              <textarea id={`reason-${title}`} name="reason" rows={4} required={reasonRequired} className="input" placeholder={reasonPlaceholder} />
            </div>
          )}
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={close} className={buttonClass("secondary")}>
              Abbrechen
            </button>
            <SubmitButton variant={confirmVariant}>{confirmLabel}</SubmitButton>
          </div>
        </ActionForm>
      </dialog>
    </>
  );
}
