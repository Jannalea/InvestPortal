/**
 * Statusdefinitionen, Bezeichnungen und die vereinfachte Darstellung
 * für Antragsteller. Reine Logik ohne Datenbankzugriff.
 */
import type { RequestStatus } from "@/generated/prisma/enums";

export const STATUS_LABELS: Record<RequestStatus, string> = {
  ENTWURF: "Entwurf",
  EINGEREICHT: "Eingereicht",
  IN_BEARBEITUNG: "In Bearbeitung",
  RUECKFRAGE_OFFEN: "Rückfrage offen",
  ANGEBOTSEINHOLUNG: "Angebotseinholung",
  ZUR_FREIGABE: "Zur Freigabe",
  UEBERARBEITUNG_ERFORDERLICH: "Überarbeitung erforderlich",
  FREIGEGEBEN: "Freigegeben",
  ABGELEHNT: "Abgelehnt",
  ZURUECKGESTELLT: "Zurückgestellt",
  AN_EINKAUF_UEBERMITTELT: "An Einkauf übermittelt",
  BESTELLT: "Bestellt",
  LIEFERUNG_AUSSTEHEND: "Lieferung ausstehend",
  GELIEFERT: "Geliefert",
  ABGESCHLOSSEN: "Abgeschlossen",
};

export type StatusTone = "neutral" | "info" | "warning" | "progress" | "success" | "danger" | "primary";

export const STATUS_TONES: Record<RequestStatus, StatusTone> = {
  ENTWURF: "neutral",
  EINGEREICHT: "info",
  IN_BEARBEITUNG: "progress",
  RUECKFRAGE_OFFEN: "warning",
  ANGEBOTSEINHOLUNG: "progress",
  ZUR_FREIGABE: "primary",
  UEBERARBEITUNG_ERFORDERLICH: "warning",
  FREIGEGEBEN: "success",
  ABGELEHNT: "danger",
  ZURUECKGESTELLT: "neutral",
  AN_EINKAUF_UEBERMITTELT: "info",
  BESTELLT: "success",
  LIEFERUNG_AUSSTEHEND: "progress",
  GELIEFERT: "success",
  ABGESCHLOSSEN: "neutral",
};

/**
 * Die fünf Schritte der vereinfachten Fortschrittsanzeige.
 * Der Prozess im Portal endet mit „An Einkauf übermittelt“ – die Beauftragung erfolgt durch den Einkauf außerhalb des Portals.
 */
export const APPLICANT_STEPS = [
  { key: "EINGEREICHT", label: "Eingereicht" },
  { key: "TECHNIK", label: "In Bearbeitung durch Technik / Medizintechnik / IT" },
  { key: "FREIGABE", label: "Freigabe durch die Klinikleitung" },
  { key: "FREIGEGEBEN", label: "Freigegeben" },
  { key: "EINKAUF", label: "An Einkauf übermittelt" },
] as const;

export type ApplicantStepKey = (typeof APPLICANT_STEPS)[number]["key"];

export interface ApplicantView {
  /** Index des aktuellen Schritts (0–4); 5 = alle Schritte abgeschlossen; -1 = noch nicht eingereicht */
  stepIndex: number;
  /** Vereinfachte Statusbezeichnung (Statusbadge) */
  label: string;
  tone: StatusTone;
  /** Was passiert als Nächstes? */
  nextStep: string;
  /** Antrag ist beendet (abgelehnt) */
  rejected: boolean;
  /** Vom Klinikmanagement zurückgestellt (keine Ablehnung, kann wieder aufgenommen werden) */
  onHold?: boolean;
  /** Antragsteller muss aktiv werden */
  actionRequired: boolean;
}

/** Status, die als „An Einkauf übermittelt“ gelten (Folgestatus aus früheren Versionen eingeschlossen). */
export const SENT_TO_PURCHASING_STATUSES: readonly RequestStatus[] = ["AN_EINKAUF_UEBERMITTELT", "BESTELLT", "LIEFERUNG_AUSSTEHEND", "GELIEFERT", "ABGESCHLOSSEN"];

/**
 * Bildet einen internen Status auf die schlanke Darstellung ab (5 Schritte + Sonderfälle).
 * Interne Zwischenschritte (z. B. Angebotseinholung, Überarbeitung) werden als „In Bearbeitung“ zusammengefasst.
 */
export function toApplicantView(status: RequestStatus, statusBeforeHold?: RequestStatus | null): ApplicantView {
  switch (status) {
    case "ENTWURF":
      return { stepIndex: -1, label: "Entwurf", tone: "neutral", nextStep: "Bitte vervollständigen Sie den Antrag und reichen Sie ihn ein.", rejected: false, actionRequired: true };
    case "EINGEREICHT":
      return { stepIndex: 0, label: "Eingereicht", tone: "info", nextStep: "Technik / Medizintechnik / IT übernimmt Ihren Antrag in Kürze.", rejected: false, actionRequired: false };
    case "IN_BEARBEITUNG":
    case "ANGEBOTSEINHOLUNG":
    case "UEBERARBEITUNG_ERFORDERLICH":
      return { stepIndex: 1, label: "In Bearbeitung", tone: "progress", nextStep: "Technik / Medizintechnik / IT prüft die Anforderung, holt Angebote ein und erstellt den Investitionsantrag.", rejected: false, actionRequired: false };
    case "RUECKFRAGE_OFFEN":
      return { stepIndex: 1, label: "Rückfrage offen", tone: "warning", nextStep: "Technik / Medizintechnik / IT hat eine Rückfrage. Bitte beantworten Sie diese im Bereich „Nachrichten“.", rejected: false, actionRequired: true };
    case "ZUR_FREIGABE":
      return { stepIndex: 2, label: "Zur Freigabe", tone: "primary", nextStep: "Die Klinikleitung prüft den Investitionsantrag und entscheidet über die Freigabe.", rejected: false, actionRequired: false };
    case "FREIGEGEBEN":
      return { stepIndex: 3, label: "Freigegeben", tone: "success", nextStep: "Der freigegebene Antrag wird an den Einkauf übermittelt.", rejected: false, actionRequired: false };
    case "AN_EINKAUF_UEBERMITTELT":
    case "BESTELLT":
    case "LIEFERUNG_AUSSTEHEND":
    case "GELIEFERT":
    case "ABGESCHLOSSEN":
      return { stepIndex: 5, label: "An Einkauf übermittelt", tone: "success", nextStep: "Der freigegebene Antrag wurde an den Einkauf übermittelt. Die Beauftragung erfolgt durch den Einkauf.", rejected: false, actionRequired: false };
    case "ZURUECKGESTELLT":
      return { stepIndex: statusBeforeHold && statusBeforeHold !== "ZURUECKGESTELLT" ? Math.max(0, toApplicantView(statusBeforeHold).stepIndex) : 1, label: "Zurückgestellt", tone: "neutral", nextStep: "Die Klinikleitung hat den Antrag vorerst zurückgestellt. Das ist keine Ablehnung: Der Antrag bleibt dokumentiert und kann jederzeit wieder aufgenommen werden.", rejected: false, onHold: true, actionRequired: false };
    case "ABGELEHNT":
      return { stepIndex: 2, label: "Abgelehnt", tone: "danger", nextStep: "Der Antrag wurde abgelehnt. Die Begründung finden Sie im Verlauf.", rejected: true, actionRequired: false };
  }
}

/** Schlanke Statusgruppen für Filter und Listen (5 Schritte + Zurückgestellt/Abgelehnt). */
export const STATUS_GROUPS: readonly { key: string; label: string; statuses: readonly RequestStatus[] }[] = [
  { key: "eingereicht", label: "Eingereicht", statuses: ["EINGEREICHT"] },
  { key: "bearbeitung", label: "In Bearbeitung", statuses: ["IN_BEARBEITUNG", "RUECKFRAGE_OFFEN", "ANGEBOTSEINHOLUNG", "UEBERARBEITUNG_ERFORDERLICH"] },
  { key: "freigabe", label: "Zur Freigabe", statuses: ["ZUR_FREIGABE"] },
  { key: "freigegeben", label: "Freigegeben", statuses: ["FREIGEGEBEN"] },
  { key: "einkauf", label: "An Einkauf übermittelt", statuses: SENT_TO_PURCHASING_STATUSES },
  { key: "zurueckgestellt", label: "Zurückgestellt", statuses: ["ZURUECKGESTELLT"] },
  { key: "abgelehnt", label: "Abgelehnt", statuses: ["ABGELEHNT"] },
];

export function statusGroup(key: string | undefined) {
  return STATUS_GROUPS.find((g) => g.key === key);
}

/** Status, in denen die Technik die Antragsdaten bearbeiten darf. */
export const TECHNIK_EDITABLE_STATUSES: readonly RequestStatus[] = [
  "EINGEREICHT",
  "IN_BEARBEITUNG",
  "RUECKFRAGE_OFFEN",
  "ANGEBOTSEINHOLUNG",
  "UEBERARBEITUNG_ERFORDERLICH",
];

/** Ab diesen Status ist der Antrag gegen Änderungen der Antragsdaten gesperrt. */
export const LOCKED_STATUSES: readonly RequestStatus[] = [
  "ZUR_FREIGABE",
  "FREIGEGEBEN",
  "ABGELEHNT",
  "AN_EINKAUF_UEBERMITTELT",
  "BESTELLT",
  "LIEFERUNG_AUSSTEHEND",
  "GELIEFERT",
  "ABGESCHLOSSEN",
];

export function isDataEditable(status: RequestStatus): boolean {
  return TECHNIK_EDITABLE_STATUSES.includes(status);
}

/** Status, die im Arbeitsbereich Technik als "offen" gelten. */
export const OPEN_TECHNIK_STATUSES: readonly RequestStatus[] = [
  "EINGEREICHT",
  "IN_BEARBEITUNG",
  "RUECKFRAGE_OFFEN",
  "ANGEBOTSEINHOLUNG",
  "UEBERARBEITUNG_ERFORDERLICH",
];

export const ORDER_STATUSES: readonly RequestStatus[] = [
  "FREIGEGEBEN",
  "AN_EINKAUF_UEBERMITTELT",
  "BESTELLT",
  "LIEFERUNG_AUSSTEHEND",
];
