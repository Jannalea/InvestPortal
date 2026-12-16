/**
 * Kostenmatrix des Formulars „Bedarfsmeldung / Investitionsanforderung“:
 * vier externe Kostenzeilen × drei Finanzierungsarten (reine Logik, testbar).
 * Die Zeilensummen werden zusätzlich in costInvestment … costProcurement gespeichert und die
 * Finanzierungsarten daraus abgeleitet – so bleiben Gesamtsumme, Dashboard und Freigabereife unverändert.
 */
import { sumMoney, type Money } from "./rules";

export const COST_ROWS = [
  { key: "investment", label: "Investitionsgut" },
  { key: "externalIt", label: "IT-Anbindung extern" },
  { key: "planning", label: "Planungsleistung extern" },
  { key: "procurement", label: "Vergabeleistung extern" },
] as const;

export const FUNDING_COLUMNS = ["Eigenmittel", "pauschale Fördermittel", "Einzelförderung"] as const;

export const INTERNAL_COST_ROWS = [
  { key: "costInternalProject", label: "Projektleistung Technik" },
  { key: "costInternalIt", label: "IT-Anbindung intern" },
  { key: "costInternalPlanning", label: "Planungsleistung intern" },
] as const;

export type CostRowKey = (typeof COST_ROWS)[number]["key"];
export type CostSplit = Record<CostRowKey, [number | null, number | null, number | null]>;

export function emptySplit(): CostSplit {
  return { investment: [null, null, null], externalIt: [null, null, null], planning: [null, null, null], procurement: [null, null, null] };
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};

/** Liest die gespeicherte Matrix (JSON) robust ein; null, wenn nichts gespeichert ist. */
export function parseCostSplit(json: unknown): CostSplit | null {
  if (!json || typeof json !== "object") return null;
  const out = emptySplit();
  for (const { key } of COST_ROWS) {
    const row = (json as Record<string, unknown>)[key];
    if (Array.isArray(row)) out[key] = [num(row[0]), num(row[1]), num(row[2])];
  }
  return out;
}

export interface LegacyCosts {
  costInvestment: Money;
  costExternalIt: Money;
  costPlanning: Money;
  costProcurement: Money;
  fundingOwn: boolean;
  fundingFlatRate: boolean;
  fundingIndividual: boolean;
}

/**
 * Matrix für ältere Anträge ohne Aufteilung: jede Zeilensumme steht in der ersten gewählten
 * Finanzierungsart (ohne Auswahl: Eigenmittel).
 */
export function splitFromLegacy(r: LegacyCosts): CostSplit {
  const col = r.fundingOwn ? 0 : r.fundingFlatRate ? 1 : r.fundingIndividual ? 2 : 0;
  const split = emptySplit();
  const rows: [CostRowKey, Money][] = [["investment", r.costInvestment], ["externalIt", r.costExternalIt], ["planning", r.costPlanning], ["procurement", r.costProcurement]];
  for (const [k, v] of rows) if (v !== null && v !== undefined) split[k][col] = v;
  return split;
}

/** Gespeicherte Matrix oder – bei Altanträgen – aus den Zeilensummen abgeleitet. */
export function effectiveSplit(costSplit: unknown, legacy: LegacyCosts): CostSplit {
  return parseCostSplit(costSplit) ?? splitFromLegacy(legacy);
}

export const rowSum = (row: readonly Money[]): number => sumMoney([...row]);

/** Summe je Finanzierungsart (Zeile „Summe“ des Formulars). */
export function columnSums(split: CostSplit): [number, number, number] {
  return [0, 1, 2].map((c) => sumMoney(COST_ROWS.map(({ key }) => split[key][c]))) as [number, number, number];
}

/** Abgeleitete Felder für Datenbank/Dashboard: Zeilensummen und gewählte Finanzierungsarten. */
export function deriveFromSplit(split: CostSplit) {
  const has = (v: Money) => v !== null && v !== undefined;
  const rowOrNull = (k: CostRowKey) => (split[k].some(has) ? rowSum(split[k]) : null);
  const cols = [0, 1, 2].map((c) => COST_ROWS.some(({ key }) => (split[key][c] ?? 0) !== 0));
  return {
    costInvestment: rowOrNull("investment"),
    costExternalIt: rowOrNull("externalIt"),
    costPlanning: rowOrNull("planning"),
    costProcurement: rowOrNull("procurement"),
    fundingOwn: cols[0],
    fundingFlatRate: cols[1],
    fundingIndividual: cols[2],
  };
}

/** Matrix in einer festen, vergleichbaren Form (für Speicherung, Hash und Änderungsprotokoll). */
export function splitToJson(split: CostSplit) {
  return Object.fromEntries(COST_ROWS.map(({ key }) => [key, split[key].map((v) => (v === null ? null : v))])) as CostSplit;
}
