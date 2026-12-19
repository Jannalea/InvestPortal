"use client";

import { useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { COST_CENTERS, costCenterLabel, type CostCenter } from "@/config/costCenters";
import { PSP_ELEMENTS, type PspElement } from "@/config/pspElements";
import { cn } from "@/lib/cn";

const norm = (s: string) => s.toLocaleLowerCase("de-DE").replace(/\s+/g, " ").trim();

/**
 * Textfeld mit aufklappender Vorschlagsliste: Tippen filtert (Teiltreffer, z. B. „Hav“ → Havarie),
 * Pfeiltasten + Enter oder Klick wählen aus.
 */
function SuggestInput<T>({
  id, name, label, value, onChange, options, match, render, onSelect, placeholder, required, readOnly,
}: {
  id: string; name?: string; label: React.ReactNode; value: string; onChange: (v: string) => void;
  options: readonly T[]; match: (o: T, q: string) => boolean; render: (o: T) => React.ReactNode; onSelect: (o: T) => void;
  placeholder?: string; required?: boolean; readOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const q = norm(value);
  const hits = useMemo(() => (q ? options.filter((o) => match(o, q)) : options).slice(0, 80), [options, match, q]);

  const choose = (o: T) => { onSelect(o); setOpen(false); };
  const move = (d: number) => {
    setOpen(true);
    setActive((a) => {
      const n = Math.max(0, Math.min(hits.length - 1, a + d));
      listRef.current?.children[n]?.scrollIntoView({ block: "nearest" });
      return n;
    });
  };

  return (
    <div className="relative">
      <label className="label" htmlFor={id}>{label}{required && " *"}</label>
      <div className="relative">
        <input
          id={id} name={name} value={value} required={required} readOnly={readOnly} autoComplete="off" placeholder={placeholder}
          role="combobox" aria-expanded={open && hits.length > 0} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={open && hits[active] ? `${listId}-${active}` : undefined}
          className="input pr-9"
          onChange={(e) => { onChange(e.target.value); setActive(0); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
            else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
            else if (e.key === "Enter" && open && hits[active]) { e.preventDefault(); choose(hits[active]); }
            else if (e.key === "Escape") setOpen(false);
          }}
        />
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
      </div>
      {open && hits.length > 0 && (
        <ul ref={listRef} id={listId} role="listbox" className="absolute z-30 mt-1 max-h-72 w-full min-w-72 overflow-auto sm:w-max sm:max-w-md rounded-xl border border-ink-200 bg-white py-1 text-sm shadow-lg">
          {hits.map((o, i) => (
            <li
              key={i} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              className={cn("cursor-pointer px-3 py-2", i === active ? "bg-brand-50 text-brand-800" : "text-ink-800 hover:bg-ink-50")}
              onMouseDown={(e) => { e.preventDefault(); choose(o); }}
              onMouseEnter={() => setActive(i)}
            >
              {render(o)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ccMatch = (c: CostCenter, q: string) => norm(c.label).includes(q) || c.number.includes(q);
const ccRender = (c: CostCenter) => <span className="flex justify-between gap-3"><span>{c.label}</span><span className="shrink-0 font-mono text-xs whitespace-nowrap text-ink-500">{c.number}</span></span>;

/**
 * Kostenstelle: Bezeichnung aus der Liste wählen, die Nummer wird automatisch übernommen (nur lesbar).
 * Gespeichert wird die Nummer (Feld `costCenter`). Ein bisheriger Wert außerhalb der Liste bleibt erhalten, bis neu gewählt wird.
 */
export function CostCenterField({ defaultValue, idPrefix = "f", required = false, hint }: { defaultValue?: string | null; idPrefix?: string; required?: boolean; hint?: string }) {
  const initial = defaultValue?.trim() ?? "";
  const [text, setText] = useState(costCenterLabel(initial) ?? "");
  const [number, setNumber] = useState(initial);
  const legacy = Boolean(number) && !costCenterLabel(number);
  return (
    <div className="grid gap-x-3 sm:col-span-2 sm:grid-cols-[1fr_9.5rem]">
      <SuggestInput
        id={`${idPrefix}-costCenterLabel`} label="Kostenstelle" required={required} value={text} placeholder="Bezeichnung eintippen, z. B. Kardiologie"
        options={COST_CENTERS} match={ccMatch} render={ccRender}
        onChange={(v) => {
          setText(v);
          const exact = COST_CENTERS.filter((c) => norm(c.label) === norm(v));
          setNumber(exact.length === 1 ? exact[0].number : "");
        }}
        onSelect={(c) => { setText(c.label); setNumber(c.number); }}
      />
      <div>
        <label className="label" htmlFor={`${idPrefix}-costCenter`}>Kostenstellen-Nr.</label>
        <input id={`${idPrefix}-costCenter`} name="costCenter" value={number} readOnly tabIndex={-1} className="input bg-ink-50 font-mono text-ink-700" placeholder="automatisch" />
      </div>
      <p className="hint sm:col-span-2">{legacy ? `Bisherige Angabe „${number}“ – bitte eine Kostenstelle aus der Liste wählen.` : hint ?? "Die Nummer wird automatisch übernommen."}</p>
    </div>
  );
}

const pspMatch = (p: PspElement, q: string) => norm(p.project).includes(q) || norm(p.element).includes(q);
const pspRender = (p: PspElement) => <span className="flex justify-between gap-3"><span>{p.project}</span><span className="shrink-0 font-mono text-xs whitespace-nowrap text-ink-500">{p.element}</span></span>;

/**
 * PSP-Element: Projekt (Bezeichnung) aus der Liste wählen → PSP-Element wird eingetragen.
 * Beide Felder bleiben frei bearbeitbar; im Feld PSP-Element kann auch nach der Nummer gesucht werden.
 */
export function PspField({ project, element, idPrefix = "f" }: { project?: string | null; element?: string | null; idPrefix?: string }) {
  const [p, setP] = useState(project ?? "");
  const [e, setE] = useState(element ?? "");
  const pick = (o: PspElement) => { setP(o.project); setE(o.element); };
  return (
    <div className="grid gap-x-3 gap-y-4 sm:col-span-2 sm:grid-cols-2">
      <SuggestInput id={`${idPrefix}-pspProject`} name="pspProject" label="Projekt (PSP)" value={p} onChange={setP} placeholder="z. B. „Hav“ eintippen" options={PSP_ELEMENTS} match={pspMatch} render={pspRender} onSelect={pick} />
      <SuggestInput id={`${idPrefix}-pspElement`} name="pspElement" label="PSP-Element" value={e} onChange={setE} placeholder="z. B. S-HT-101-00028-1-1" options={PSP_ELEMENTS} match={pspMatch} render={pspRender} onSelect={pick} />
      <p className="hint -mt-2 sm:col-span-2">Aus der Liste wählen oder selbst eintragen bzw. ändern.</p>
    </div>
  );
}
