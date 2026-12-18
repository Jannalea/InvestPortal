/**
 * Fachliche Geschäftsregeln (reine Logik, testbar ohne Datenbank).
 */

export const REQUIRED_OFFER_COUNT = 3;
/**
 * Drei Vergleichsangebote erst ab diesem Angebotspreis der Firma (netto, ohne zusätzliche IT-Anbindung, Planung usw.);
 * darunter genügt ein Angebot (Vorgabe 18.12.2026).
 */
export const THREE_OFFERS_FROM = 5000;

/** Mehrwertsteuersatz zur Umrechnung von Brutto-Angeboten auf netto (Regelsatz). */
export const VAT_RATE = 0.19;

/** Nettopreis eines Angebots; Bruttopreise werden mit 19 % MwSt. zurückgerechnet (centgenau). */
export function offerNetPrice(price: number | null, isGross?: boolean | null): number | null {
  if (price === null) return null;
  return isGross ? Math.round((price / (1 + VAT_RATE)) * 100) / 100 : price;
}

/** Maßgeblicher Netto-Angebotspreis: das bevorzugte Angebot, solange keins gewählt ist das höchste erfasste Angebot. */
export function offerBasisPrice(offers: { id: string; price: number | null; gross?: boolean | null }[], preferredOfferId?: string | null): number | null {
  const pref = offers.find((o) => o.id === preferredOfferId);
  if (pref) return offerNetPrice(pref.price, pref.gross);
  const prices = offers.map((o) => offerNetPrice(o.price, o.gross)).filter((p): p is number => p !== null);
  return prices.length ? Math.max(...prices) : null;
}

/** Müssen bei diesem Netto-Angebotspreis drei Vergleichsangebote vorliegen? */
export function threeOffersRequired(offerNetPrice: number | null | undefined): boolean {
  return offerNetPrice !== null && offerNetPrice !== undefined && offerNetPrice >= THREE_OFFERS_FROM;
}

/**
 * Investitionsgüter erst ab diesem Nettopreis pro Stück (wie im Formular: „Investitionsgüter (>1.000 € netto/ST)“);
 * darunter handelt es sich um Wirtschaftsgüter, die über Servity bestellt werden.
 */
export const MIN_INVESTMENT = 1000;
export const SERVITY_HINT =
  "Investitionen sind erst ab 1.000 € netto pro Stück möglich. Bitte stelle für Wirtschaftsgüter unter 1.000 € netto pro Stück einen Antrag im Servity (Fragen an innendienst.agh@asklepios.com).";

/** Prüft die Mindestgrenze anhand des Nettopreises pro Stück; liefert den Hinweis oder null. Der Preis ist für niemanden Pflicht – ohne Preis keine Prüfung. */
export function minimumInvestmentIssue(netUnitPrice: number | null | undefined): string | null {
  if (netUnitPrice === null || netUnitPrice === undefined) return null;
  return netUnitPrice < MIN_INVESTMENT ? SERVITY_HINT : null;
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
  /** Netto-Angebotspreis der Firma (bevorzugtes bzw. höchstes Angebot) für die 3-Angebote-Regel */
  offerNetPrice?: number | null;
  /** Geschätzter Nettopreis pro Stück (Mindestgrenze 1.000 €, optional) */
  netUnitPrice?: number | null;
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
  const minIssue = minimumInvestmentIssue(r.netUnitPrice);
  if (minIssue) issues.push(minIssue);
  if (r.offerCount === 0) issues.push("Es liegt kein Angebot vor.");
  if (threeOffersRequired(r.offerNetPrice) && r.offerCount < REQUIRED_OFFER_COUNT && blank(r.fewerOffersReason)) {
    issues.push(`Ab 5.000 € Angebotspreis (netto) sind ${REQUIRED_OFFER_COUNT} Vergleichsangebote nötig – bitte weitere Angebote erfassen oder Begründung angeben.`);
  }
  if (!r.preferredOfferId) issues.push("Es wurde kein bevorzugtes Angebot ausgewählt.");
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
