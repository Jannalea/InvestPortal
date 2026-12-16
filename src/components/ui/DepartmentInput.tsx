/** Eingabefeld „Fachabteilung“ mit Vorschlägen bereits vorhandener Fachabteilungen (einheitliche Schreibweise). */
export function DepartmentInput({ suggestions, defaultValue, id = "department", required = true }: { suggestions: string[]; defaultValue?: string | null; id?: string; required?: boolean }) {
  return (
    <div>
      <label className="label" htmlFor={id}>Fachabteilung{required && " *"}</label>
      <input id={id} name="department" list={`${id}-list`} required={required} defaultValue={defaultValue ?? ""} className="input" placeholder="z. B. Kardiologie" autoComplete="off" />
      <datalist id={`${id}-list`}>
        {suggestions.map((d) => <option key={d} value={d} />)}
      </datalist>
      <p className="hint">Kolleginnen und Kollegen derselben Fachabteilung sehen gegenseitig ihre eingereichten Anträge. Bitte vorhandene Schreibweise wählen.</p>
    </div>
  );
}
