"use client";

import { useState, useTransition } from "react";
import { Loader2, Mail } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Card";
import { sendToPurchasingAction } from "@/app/actions/requests";

/**
 * Öffnet die E-Mail an den Einkauf als Outlook-Entwurf (.eml mit PDF-Anhang).
 * Beim ersten Öffnen wird der Status „An Einkauf übermittelt“ gesetzt; versendet wird
 * ausschließlich durch die Person selbst in Outlook.
 */
export function PurchasingMailButton({ requestId, alreadySent }: { requestId: string; alreadySent: boolean }) {
  const href = `/antraege/${requestId}/einkauf-mail`;
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (alreadySent && !pending) {
    return <a href={href} className={buttonClass("secondary", "md", "w-full")}><Mail className="h-4 w-4" />E-Mail erneut öffnen</a>;
  }
  const open = () =>
    start(async () => {
      setError(null);
      const fd = new FormData();
      fd.set("requestId", requestId);
      const res = await sendToPurchasingAction(null, fd);
      if (res && !res.ok) setError(res.error);
      else window.location.href = href; // Download der .eml – Outlook öffnet den Entwurf
    });
  return (
    <div className="space-y-3">
      {error && <Alert tone="danger">{error}</Alert>}
      <button type="button" onClick={open} disabled={pending} className={buttonClass("primary", "md", "w-full")}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}E-Mail an Einkauf in Outlook öffnen
      </button>
    </div>
  );
}
