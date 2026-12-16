/**
 * Fachliche Geschäftsregeln (reine Logik, testbar ohne Datenbank).
 */

export const REQUIRED_OFFER_COUNT = 3;

export type Money = number | null | undefined;

export function sumMoney(values: Money[]): number {
  const cents = values.reduce<number>((acc, v) => acc + Math.round((v ?? 0) * 100), 0);
  return cents / 100;
}

export interface CostInput {
  costInvestment?: Money;
  costExternalIt?: Money;
  costPlanning?: Money;
  costProcurement?: Money;
  positions?: { amount: Money }[];
}

/** Gesamtinvestitionssumme – wird immer berechnet, nie manuell erfasst. */
export function calculateTotal(c: CostInput): number {
  return sumMoney([
    c.costInvestment,
    c.costExternalIt,
    c.costPlanning,
    c.costProcurement,
    ...(c.positions ?? []).map((p) => p.amount),
  ]);
}

export function formatRequestNumber(year: number, sequence: number): string {
  return `INV-${year}-${String(sequence).padStart(4, "0")}`;
}

export interface ApprovalReadinessInput extends CostInput {
  title?: string | null;
  department?: string | null;
  description?: string | null;
  justification?: string | null;
  costCenter?: string | null;
  investmentType?: string | null;
  fundingOwn?: boolean;
  fundingFlatRate?: boolean;
  fundingIndividual?: boolean;
  offerCount: number;
  fewerOffersReason?: string | null;
  preferredOfferId?: string | null;
  recommendation?: string | null;
  checkingDepartment?: string | null;
  checkingDepartmentOther?: string | null;
  serviceBy?: string | null;
  deliveryPointType?: string | null;
  deliveryPoint?: string | null;
  sharepointId?: string | null;
}

/** Ab diesem Betrag verlangt das AGH-Formular eine Antrags-ID (Sharepoint). */
export const SHAREPOINT_THRESHOLD = 100_000;

/**
 * Prüft, ob ein Antrag zur Freigabe eingereicht werden kann.
 * Liefert eine Liste fehlender Angaben (leer = bereit).
 */
export function approvalReadinessIssues(r: ApprovalReadinessInput): string[] {
  const issues: string[] = [];
  const blank = (s?: string | null) => !s || !s.trim();

  if (blank(r.title)) issues.push("Bezeichnung des Investitionsguts fehlt.");
  if (blank(r.department)) issues.push("Abteilung fehlt.");
  if (blank(r.description)) issues.push("Beschreibung fehlt.");
  if (blank(r.justification)) issues.push("Begründung fehlt.");
  if (blank(r.costCenter)) issues.push("Kostenstelle fehlt.");
  if (!r.checkingDepartment) issues.push("b) 1. Prüfende Abteilung bzw. Gesellschaft fehlt.");
  else if (r.checkingDepartment === "SONSTIGE" && blank(r.checkingDepartmentOther)) issues.push("b) 1. Prüfende Abteilung „Sonstige“: bitte angeben.");
  if (!r.investmentType) issues.push("b) 2. Investitionsform (Neu, Ersatz, Erweiterung) fehlt.");
  if (!r.serviceBy) issues.push("b) 4. Serviceleistung durch … fehlt.");
  if (!r.deliveryPointType) issues.push("b) 5. Anlieferstelle fehlt.");
  else if (r.deliveryPointType === "SONSTIGE" && blank(r.deliveryPoint)) issues.push("b) 5. Anlieferstelle „Sonstige“: bitte angeben.");
  if (calculateTotal(r) >= SHAREPOINT_THRESHOLD && blank(r.sharepointId)) issues.push("Investition ab 100 T€: Antrags-ID (Sharepoint) fehlt.");
  if (!r.fundingOwn && !r.fundingFlatRate && !r.fundingIndividual) issues.push("Mindestens eine Finanzierungsart muss ausgewählt sein.");
  if (calculateTotal(r) <= 0) issues.push("Die Gesamtinvestitionssumme muss größer als 0 € sein.");
  if (r.offerCount === 0) issues.push("Es liegt kein Angebot vor.");
  if (r.offerCount < REQUIRED_OFFER_COUNT && blank(r.fewerOffersReason)) {
    issues.push(`Es liegen weniger als ${REQUIRED_OFFER_COUNT} Vergleichsangebote vor – bitte Begründung angeben.`);
  }
  if (!r.preferredOfferId) issues.push("Es wurde kein bevorzugtes Angebot ausgewählt.");
  if (blank(r.recommendation)) issues.push("Die fachliche Empfehlung der Technik / Medizintechnik / IT fehlt.");
  return issues;
}

/** Prüft, ob eine E-Mail-Adresse zu einer erlaubten Domain gehört. */
export function isAllowedEmail(email: string, allowedDomains: string[]): boolean {
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at < 1 || at === normalized.length - 1) return false;
  const domain = normalized.slice(at + 1);
  return allowedDomains.map((d) => d.trim().toLowerCase()).filter(Boolean).includes(domain);
}
