/**
 * Empfänger-Routing für den Testmodus: Im Testmodus werden E-Mails
 * ausschließlich an die konfigurierten Testempfänger zugestellt.
 */
export type MailMode = "test" | "live";

export interface RoutingResult {
  actual: string[];
  rerouted: boolean;
}

export function parseAddressList(value: string | undefined | null): string[] {
  return (value ?? "")
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function routeRecipients(intended: string[], mode: MailMode, testRecipients: string[]): RoutingResult {
  if (mode === "live") return { actual: intended, rerouted: false };
  if (testRecipients.length === 0) {
    throw new Error("Testmodus aktiv, aber keine Testempfänger (MAIL_TEST_RECIPIENTS) konfiguriert – Versand blockiert.");
  }
  const allowed = new Set(testRecipients.map((r) => r.toLowerCase()));
  const allIntendedAreTestRecipients = intended.length > 0 && intended.every((r) => allowed.has(r.toLowerCase()));
  return allIntendedAreTestRecipients
    ? { actual: intended, rerouted: false }
    : { actual: testRecipients, rerouted: true };
}

/** Idempotenzschlüssel für die Übermittlung an den Einkauf: genau einer je Freigabe. */
export function purchasingIdempotencyKey(requestId: string, approvalId: string): string {
  return `einkauf:${requestId}:${approvalId}`;
}
