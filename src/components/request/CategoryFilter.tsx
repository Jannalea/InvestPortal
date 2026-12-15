import { CATEGORY_KEYS, CATEGORY_LABELS } from "@/lib/format";
import type { Fachbereich } from "@/generated/prisma/enums";

/** Liest den Fachbereich-Filter (?fachbereich=…) – ungültige Werte werden ignoriert. */
export function parseCategory(v: string | undefined): Fachbereich | undefined {
  return v && v in CATEGORY_LABELS ? (v as Fachbereich) : undefined;
}

/** Auswahlfeld „Fachbereich“ für Filterformulare (GET). */
export function CategorySelect({ value, className = "input sm:max-w-[13rem]", id }: { value?: string; className?: string; id?: string }) {
  return (
    <select id={id} name="fachbereich" defaultValue={value ?? ""} className={className} aria-label="Fachbereich">
      <option value="">Alle Fachbereiche</option>
      {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
    </select>
  );
}
