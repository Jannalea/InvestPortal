"use client";

import { Building2, Camera, FileText, Monitor, Paperclip, Stethoscope } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import type { ActionResult } from "@/lib/action-result";
import { DepartmentInput } from "@/components/ui/DepartmentInput";

export interface RequestFormDefaults {
  requestId?: string;
  title?: string;
  department?: string;
  description?: string;
  justification?: string;
  urgency?: string;
  category?: string;
  estimatedPrice?: string;
  desiredDeliveryDate?: string;
  costCenter?: string;
  requesterPhone?: string;
}

const CATEGORIES = [
  { v: "MEDIZINTECHNIK", l: "Medizintechnik", d: "Medizinische Geräte, z. B. Ultraschall, Monitore, Endoskopie", icon: Stethoscope },
  { v: "BETRIEBSTECHNIK", l: "Betriebstechnik", d: "Gebäude, Haustechnik, Mobiliar, Versorgung", icon: Building2 },
  { v: "IT", l: "IT", d: "Hardware, Software, Netzwerk, Telefonie", icon: Monitor },
] as const;

const URGENCIES = [
  { v: "NIEDRIG", l: "Niedrig", d: "Planbar, kein Zeitdruck" },
  { v: "MITTEL", l: "Mittel", d: "In den nächsten Monaten" },
  { v: "HOCH", l: "Hoch", d: "Zeitnah erforderlich" },
  { v: "KRITISCH", l: "Kritisch", d: "Patientenversorgung gefährdet" },
];

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="card p-5 sm:p-7">
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">{n}</span>
        <h2 className="text-lg font-semibold text-ink-900">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function FileField({ name, label, icon, accept, hint }: { name: string; label: string; icon: React.ReactNode; accept: string; hint: string }) {
  return (
    <label className="group flex cursor-pointer flex-col gap-2 rounded-xl border border-dashed border-ink-300 bg-ink-50/50 p-4 transition hover:border-brand-400 hover:bg-brand-50/40">
      <span className="flex items-center gap-2 text-sm font-semibold text-ink-800">{icon}{label}</span>
      <input type="file" name={name} multiple accept={accept} className="text-xs text-ink-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-700 file:shadow-xs" />
      <span className="text-xs text-ink-500">{hint}</span>
    </label>
  );
}

export function RequestForm({ action, defaults = {}, applicant, maxUploadMb = 15, chooseDepartment = false }: { action: (p: ActionResult, f: FormData) => Promise<ActionResult>; defaults?: RequestFormDefaults; applicant: { name: string; email: string; department: string | null; phone?: string | null }; maxUploadMb?: number; chooseDepartment?: boolean }) {
  return (
    <ActionForm action={action} className="space-y-6">
      {defaults.requestId && <input type="hidden" name="requestId" value={defaults.requestId} />}

      <Section n={1} title="Was wird benötigt?">
        <fieldset className="mb-6">
          <legend className="label">Fachbereich *</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {CATEGORIES.map((c) => (
              <label key={c.v} className="relative flex cursor-pointer flex-col rounded-xl border border-ink-200 p-4 transition hover:border-brand-300 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:checked]:ring-2 has-[:checked]:ring-brand-100">
                <input type="radio" name="category" value={c.v} required defaultChecked={defaults.category === c.v} className="sr-only" />
                <span className="flex items-center gap-2 font-semibold text-ink-900"><c.icon className="h-4 w-4 text-brand-600" aria-hidden />{c.l}</span>
                <span className="mt-0.5 text-xs text-ink-500">{c.d}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="title">Bezeichnung des Investitionsguts *</label>
            <input id="title" name="title" required maxLength={200} defaultValue={defaults.title} className="input" placeholder="z. B. Mobiles Ultraschallgerät" />
          </div>
          <div className="sm:col-span-2">
            {chooseDepartment || !applicant.department ? (
              <DepartmentInput label="(Fach-)Abteilung" defaultValue={defaults.department ?? applicant.department} hint={false} />
            ) : (
              <>
                <span className="label">(Fach-)Abteilung</span>
                <div className="input bg-ink-50 text-ink-700">{applicant.department}</div>
                <p className="hint">Aus Ihrem Benutzerkonto übernommen.</p>
              </>
            )}
          </div>
          <div>
            <label className="label" htmlFor="costCenter">Kostenstelle</label>
            <input id="costCenter" name="costCenter" defaultValue={defaults.costCenter} className="input" placeholder="falls bekannt" />
          </div>
          <div>
            <label className="label" htmlFor="requesterPhone">Tel/Fax-Nr.</label>
            <input id="requesterPhone" name="requesterPhone" defaultValue={defaults.requesterPhone ?? applicant.phone ?? ""} className="input" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="description">1. Definition Investitionsgut *</label>
            <textarea id="description" name="description" required rows={4} defaultValue={defaults.description} className="input" placeholder="Was genau wird benötigt? Besondere Anforderungen, Maße, Anzahl …" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="justification">2. Begründung Beschaffungsanfrage *</label>
            <textarea id="justification" name="justification" required rows={4} defaultValue={defaults.justification} className="input" placeholder="Warum wird die Investition benötigt? z. B. Altgerät defekt, neue Leistung, Patientensicherheit …" />
          </div>
        </div>
      </Section>

      <Section n={2} title="Wie dringend ist es?">
        <fieldset>
          <legend className="sr-only">Dringlichkeit *</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {URGENCIES.map((u) => (
              <label key={u.v} className="relative flex cursor-pointer flex-col rounded-xl border border-ink-200 p-4 transition hover:border-brand-300 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:checked]:ring-2 has-[:checked]:ring-brand-100">
                <input type="radio" name="urgency" value={u.v} required defaultChecked={(defaults.urgency ?? "MITTEL") === u.v} className="sr-only" />
                <span className="font-semibold text-ink-900">{u.l}</span>
                <span className="mt-0.5 text-xs text-ink-500">{u.d}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </Section>

      <Section n={3} title="Optionale Angaben">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="estimatedPrice">Geschätzter Preis (€)</label>
            <input id="estimatedPrice" name="estimatedPrice" inputMode="decimal" defaultValue={defaults.estimatedPrice} className="input" placeholder="z. B. 12.500,00" />
            <p className="hint">Eine grobe Schätzung genügt.</p>
          </div>
          <div>
            <label className="label" htmlFor="desiredDeliveryDate">Gewünschter Liefertermin</label>
            <input id="desiredDeliveryDate" name="desiredDeliveryDate" type="date" defaultValue={defaults.desiredDeliveryDate} className="input" />
          </div>
          <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
            <FileField name="photos" label="Foto" icon={<Camera className="h-4 w-4 text-brand-600" />} accept="image/*" hint="z. B. vom defekten Altgerät" />
            <FileField name="offers" label="Angebot" icon={<FileText className="h-4 w-4 text-brand-600" />} accept=".pdf,image/*,.doc,.docx" hint="Falls bereits vorhanden" />
            <FileField name="documents" label="Weitere Dokumente" icon={<Paperclip className="h-4 w-4 text-brand-600" />} accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.txt" hint={`PDF, Bilder, Office · max. ${maxUploadMb} MB`} />
          </div>
        </div>
      </Section>

      <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="text-sm text-ink-600">
          Name Anforderer: <span className="font-semibold text-ink-900">{applicant.name}</span> · {applicant.email}
          <p className="text-xs text-ink-500">Klinik und Datum werden automatisch eingetragen. Die inhaltliche und finanzielle Prüfung ergänzt die Technik / Medizintechnik / IT.</p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <SubmitButton variant="secondary" name="intent" value="draft" formNoValidate>Als Entwurf speichern</SubmitButton>
          <SubmitButton size="lg" name="intent" value="submit" pendingText="Wird eingereicht …">Antrag einreichen</SubmitButton>
        </div>
      </div>
    </ActionForm>
  );
}
