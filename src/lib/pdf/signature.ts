/**
 * Freigabekennzeichnung im PDF.
 *
 * Prototyp: dokumentierter Freigabevermerk (Text), KEINE qualifizierte
 * elektronische Signatur und keine wiederverwendbare Unterschriftsgrafik.
 *
 * Später kann hier ein Anbieter für fortgeschrittene/qualifizierte
 * elektronische Signaturen (z. B. über einen Signaturdienst) angebunden werden:
 * Ein SignatureProvider erhält das fertige PDF und liefert das signierte PDF zurück.
 */
import type { ApprovalMark } from "./types";

export interface SignatureProvider {
  id: string;
  /** Textzeilen für den sichtbaren Freigabebereich */
  visibleLines(mark: ApprovalMark): string[];
  /** Nachbearbeitung des fertigen PDFs (z. B. kryptografische Signatur). */
  finalize(pdf: Uint8Array, mark: ApprovalMark): Promise<Uint8Array>;
}

export const approvalNoteProvider: SignatureProvider = {
  id: "FREIGABEVERMERK",
  visibleLines(mark) {
    const fmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
    return [
      "Digital freigegeben durch:",
      mark.name,
      mark.jobTitle ?? "Klinikmanagement",
      `${fmt.format(mark.decidedAt).replace(",", "")} Uhr`,
      `Benutzerkennung: ${mark.email}`,
      `Prüfsumme des freigegebenen Datenstands (SHA-256): ${mark.dataHash.slice(0, 32)}…`,
    ];
  },
  async finalize(pdf) {
    return pdf;
  },
};

export function getSignatureProvider(): SignatureProvider {
  return approvalNoteProvider;
}
