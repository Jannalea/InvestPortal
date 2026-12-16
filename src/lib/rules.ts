/**
 * Fachliche Geschäftsregeln (reine Logik, testbar ohne Datenbank).
 */

export const REQUIRED_OFFER_COUNT = 3;

/** Investitionen sind erst ab diesem Betrag möglich; darunter wird über Servity bestellt (Wirtschaftsgüter). */
export const MIN_INVESTMENT = 1000;
export const SERVITY_HINT =
  "Investitionen sind erst ab 1.000 € möglich. Bitte stellen Sie für Beträge unter 1.000 € einen Antrag im Servity (Fragen an innendienst.agh@asklepios.com).";

/** Prüft die Mindestgrenze für Investitionen; liefert den Hinweis oder null. */
export function minimumInvestmentIssue(amount: number | null | undefined): string | null {
  if (amount === null || amount === undefined) return "Bitte geben Sie den geschätzten Preis an (Investitionen erst ab 1.000 €).";
  return amount < MIN_INVESTMENT ? SERVITY_HINT : null;
}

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
  /** Beschreibung ist kein Feld des Formulars mehr und daher optional. */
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
  replacedDeviceNumber?: string | null;
}

/**
 * Prüft, ob ein Antrag zur Freigabe eingereicht werden kann.
 * Liefert eine Liste fehlender Angaben (leer = bereit).
 */
export function approvalReadinessIssues(r: ApprovalReadinessInput): string[] {
  const issues: string[] = [];
  const blank = (s?: string | null) => !s || !s.trim();

  if (blank(r.title)) issues.push("Bezeichnung des Investitionsguts fehlt.");
  if (blank(r.department)) issues.push("Abteilung fehlt.");
  if (blank(r.justification)) issues.push("Begründung fehlt.");
  if (blank(r.costCenter)) issues.push("Kostenstelle fehlt.");
  if (!r.investmentType) issues.push("Bitte „Ersatzbeschaffung“ oder „Zusätzliches Gerät“ (Neu / Erweiterung) ankreuzen.");
  else if (r.investmentType === "ERSATZBESCHAFFUNG" && blank(r.replacedDeviceNumber)) issues.push("Ersatzbeschaffung: Gerätenummer des zu ersetzenden Geräts fehlt.");
  if (!r.fundingOwn && !r.fundingFlatRate && !r.fundingIndividual) issues.push("Bitte die Kosten mindestens einer Finanzierungsart (Eigenmittel, pauschale Fördermittel, Einzelförderung) zuordnen.");
  if (calculateTotal(r) <= 0) issues.push("Die Gesamtinvestitionssumme muss größer als 0 € sein.");
  else if (calculateTotal(r) < MIN_INVESTMENT) issues.push(SERVITY_HINT);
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
