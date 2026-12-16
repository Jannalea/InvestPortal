import "server-only";
import { canonicalDepartment } from "@/config/departments";

/** Einheitliche Schreibweise: Leerzeichen bereinigen. */
export function cleanDepartment(v: FormDataEntryValue | string | null | undefined): string | null {
  const s = String(v ?? "").trim().replace(/\s+/g, " ");
  return s || null;
}

/**
 * Fachabteilung aus einem Formular übernehmen: nur Werte aus der festen Liste.
 * `keep` erlaubt, eine bisherige Angabe außerhalb der Liste unverändert zu behalten.
 * Rückgabe: Wert, null (keine Angabe) oder `false` (ungültig).
 */
export function departmentFromForm(v: FormDataEntryValue | null, keep?: string | null): string | null | false {
  const s = cleanDepartment(v);
  if (!s) return null;
  const known = canonicalDepartment(s);
  if (known) return known;
  if (keep && cleanDepartment(keep) === s) return keep;
  return false;
}

export const INVALID_DEPARTMENT = "Bitte wählen Sie Ihre Fachabteilung aus der Liste.";
