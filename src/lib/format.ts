/** Formatierung für die deutsche Oberfläche: TT.MM.JJJJ und Euro. */
const TZ = "Europe/Berlin";

const dateFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: TZ });
const dateTimeFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ });
const eurFmt = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "–";
  return dateFmt.format(new Date(d));
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "–";
  return `${dateTimeFmt.format(new Date(d)).replace(",", "")} Uhr`;
}

export function formatEuro(v: number | string | null | undefined | { toString(): string }): string {
  if (v === null || v === undefined || v === "") return "–";
  const n = typeof v === "number" ? v : Number(v.toString());
  return Number.isFinite(n) ? eurFmt.format(n) : "–";
}

export function toNumber(v: { toString(): string } | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const n = typeof v === "number" ? v : Number(v.toString());
  return Number.isFinite(n) ? n : null;
}

/** Wert für <input type="date"> (JJJJ-MM-TT) */
export function toDateInput(d: Date | null | undefined): string {
  if (!d) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return parts;
}

/** Deutsches Zahlenformat ("1.234,56") oder "1234.56" in Zahl umwandeln */
export function parseMoney(input: FormDataEntryValue | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  let s = String(input).trim().replace(/[€\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  // „1.200“ bzw. „58.900“ ohne Komma: Punkte sind Tausendertrennzeichen
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) throw new Error(`Ungültiger Betrag: „${input}“`);
  return Math.round(n * 100) / 100;
}

export function parseDateInput(input: FormDataEntryValue | null | undefined): Date | null {
  const s = String(input ?? "").trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(`Ungültiges Datum: „${s}“`);
  return new Date(`${s}T12:00:00Z`);
}

export const CATEGORY_LABELS = { MEDIZINTECHNIK: "Medizintechnik", BETRIEBSTECHNIK: "Betriebstechnik", IT: "IT" } as const;
export const CATEGORY_KEYS = Object.keys(CATEGORY_LABELS) as (keyof typeof CATEGORY_LABELS)[];
export const URGENCY_LABELS = { NIEDRIG: "Niedrig", MITTEL: "Mittel", HOCH: "Hoch", KRITISCH: "Kritisch" } as const;
/** Beschriftungen wie im AGH-Formular „Investitionsanforderung“ */
export const INVESTMENT_TYPE_LABELS = { NEUANSCHAFFUNG: "Neu", ERSATZBESCHAFFUNG: "Ersatz", ERWEITERUNG: "Erweiterung" } as const;
export const PRUEF_ABTEILUNG_LABELS = { PFLEGEDIENSTLEITUNG: "Pflegedienstleitung", TECHNIK: "Technik", MEDIZINTECHNIK: "Medizintechnik", SONSTIGE: "Sonstige" } as const;
export const SERVICE_LABELS = { TECHNIK: "Technik", MEDIZINTECHNIK: "Medizintechnik", LIEFERANT: "Lieferant (mit Angebot)" } as const;
export const ANLIEFERSTELLE_LABELS = { TECHNIK: "Technik", MEDIZINTECHNIK: "Medizintechnik", SONSTIGE: "Sonstige" } as const;
export const ROLE_LABELS = { ANTRAGSTELLER: "Antragsteller", TECHNIK: "Technik / Medizintechnik / IT", KLINIKMANAGEMENT: "Klinikmanagement", EINKAUF: "Einkauf" } as const;
/** Rollen, die vergeben werden können – der Einkauf ist (noch) nicht im Portal. */
export const ASSIGNABLE_ROLES = ["ANTRAGSTELLER", "TECHNIK", "KLINIKMANAGEMENT"] as const;
export const DOCUMENT_KIND_LABELS = { FOTO: "Foto", ANGEBOT: "Angebot", SONSTIGES: "Dokument", ANTRAG_FINAL: "Freigegebener Investitionsantrag" } as const;

/** Vorname für die persönliche Ansprache (ohne Titel wie „Dr.“ oder „Prof.“). */
export function firstName(fullName: string | null | undefined): string {
  const parts = (fullName ?? "").trim().split(/\s+/).filter((p) => p && !/^(dr|prof|dipl|med|rer|nat|phil|pd)\.?(-[\w.]+)?$/i.test(p.replace(/\.$/, "")) && !p.endsWith("."));
  return parts[0] ?? (fullName ?? "").trim();
}
