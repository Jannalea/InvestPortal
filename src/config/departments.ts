/**
 * Fachabteilungen und Bereiche der Asklepios Klinik Barmbek (Auswahlliste bei Registrierung,
 * Einladung und in der Benutzerverwaltung). Zentral hier pflegen.
 * Die Gruppen „Funktionsbereiche“ sowie „Verwaltung, Dienste und Sonstige“ sind eine Annahme
 * (siehe docs/ARCHITEKTUR.md, Annahmen).
 */
export const DEPARTMENT_GROUPS: readonly { label: string; items: readonly string[] }[] = [
  {
    label: "Fachabteilungen",
    items: [
      "Anästhesie", "Augenheilkunde", "Allgemein- und Viszeralchirurgie", "Thoraxchirurgie", "Orthopädie und Unfallchirurgie",
      "Urologie", "Gynäkologie", "Geburtshilfe", "Brustzentrum", "Neonatologie", "Kardiologie", "Gastroenterologie",
      "Pneumologie", "Nephrologie", "Neurologie", "Onkologie", "Radiologie",
    ],
  },
  {
    label: "Normalstationen",
    items: [
      "Station 0B", "Station 1A", "Station 1B", "Station 1C", "Station 1D", "Station 2A", "Station 2B", "Station 2C", "Station 2D", "Station 2E",
      "Station 3A", "Station 3B", "Station 3C", "Station 3D", "Station 4A", "Station 4B", "Station 4C", "Station 4D",
    ],
  },
  {
    label: "Intensiv- und Überwachungsbereiche",
    items: ["Intensivstation A", "Intensivstation B Akut", "Intensivstation B Weaning", "IMC", "Stroke Unit"],
  },
  {
    label: "Funktionsbereiche",
    items: [
      "Zentral-OP", "Eingriffsräume", "Zentrale Sterilgutversorgung (ZSVA)", "ZNA", "Herzkatheterlabor", "Dialyse", "Endoskopie",
      "Sonographiezentrum", "Schlaflabor", "Sprechstundenbereich Augenheilkunde", "Chirurgischer Sprechstundenbereich",
      "Orthopädischer Sprechstundenbereich", "Urologischer Sprechstundenbereich", "Viszeralmedizinischer Sprechstundenbereich",
      "Prämedikation", "Therapie",
    ],
  },
  {
    label: "Verwaltung, Dienste und Sonstige",
    items: [
      "Sozialdienst", "Krankenhausapotheke", "Geschäftsführende Direktion", "Pflegedirektion", "Controlling", "Patientenaufnahme",
      "Patientenabrechnung", "Betriebstechnik", "Medizintechnik", "IT", "Logistik", "Patiententransport", "Reinigung",
      "Krankenhaushygiene", "Zentralarchiv", "Betriebsrat", "Sonstige",
    ],
  },
];

export const DEPARTMENTS: readonly string[] = DEPARTMENT_GROUPS.flatMap((g) => g.items);

const byKey = new Map(DEPARTMENTS.map((d) => [d.toLowerCase(), d]));

/** Liefert die Schreibweise aus der Liste oder null, wenn der Wert nicht in der Liste steht. */
export function canonicalDepartment(v: string | null | undefined): string | null {
  const key = String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return byKey.get(key) ?? null;
}
