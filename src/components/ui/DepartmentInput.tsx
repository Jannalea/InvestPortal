import { DEPARTMENT_GROUPS, DEPARTMENTS_UNGROUPED, canonicalDepartment } from "@/config/departments";

/**
 * Auswahl „Fachabteilung“ aus der festen Liste (src/config/departments.ts).
 * Ein bisheriger Wert außerhalb der Liste wird zusätzlich angezeigt, damit er beim Speichern erhalten bleiben kann.
 */
export function DepartmentInput({ defaultValue, id = "department", required = true, hint = true, label = "Fachabteilung" }: { defaultValue?: string | null; id?: string; required?: boolean; hint?: boolean; label?: string }) {
  const current = defaultValue?.trim() || "";
  const known = canonicalDepartment(current);
  const legacy = current && !known ? current : null;
  return (
    <div>
      <label className="label" htmlFor={id}>{label}{required && " *"}</label>
      <select id={id} name="department" required={required} defaultValue={known ?? legacy ?? ""} className="input">
        <option value="">{required ? "Bitte auswählen …" : "– keine Angabe –"}</option>
        {legacy && <option value={legacy}>{legacy} (bisherige Angabe)</option>}
        {DEPARTMENT_GROUPS.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.items.map((d) => <option key={d} value={d}>{d}</option>)}
          </optgroup>
        ))}
        {DEPARTMENTS_UNGROUPED.map((d) => <option key={d} value={d}>{d}</option>)}
      </select>
      {hint && <p className="hint">Kolleginnen und Kollegen derselben Fachabteilung sehen gegenseitig ihre eingereichten Anträge.</p>}
    </div>
  );
}
