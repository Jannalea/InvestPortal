import { ClipboardList } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { updateTechnikDataAction } from "@/app/actions/requests";
import { CATEGORY_KEYS, CATEGORY_LABELS, formatDate, formatEuro, INVESTMENT_TYPE_LABELS, toDateInput, toNumber, URGENCY_LABELS } from "@/lib/format";
import type { FullRequest } from "@/lib/services/queries";
import { totalOf, preferredSupplier } from "@/lib/services/snapshot";

const money = (v: unknown) => {
  const n = toNumber(v as never);
  return n === null ? "" : n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const yn = (b: boolean) => (b ? "Ja" : "Nein");

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-ink-100 pt-6 first:border-t-0 first:pt-0">
      <legend className="mb-4 text-sm font-semibold tracking-wide text-brand-700 uppercase">{title}</legend>
      {children}
    </fieldset>
  );
}

function Input({ name, label, defaultValue, type = "text", span = 1, required, inputMode, placeholder }: { name: string; label: string; defaultValue?: string | null; type?: string; span?: 1 | 2 | 3; required?: boolean; inputMode?: "decimal"; placeholder?: string }) {
  return (
    <div className={span === 2 ? "sm:col-span-2" : span === 3 ? "sm:col-span-2 lg:col-span-3" : undefined}>
      <label className="label" htmlFor={`f-${name}`}>{label}{required && " *"}</label>
      <input id={`f-${name}`} name={name} type={type} defaultValue={defaultValue ?? ""} required={required} inputMode={inputMode} placeholder={placeholder} className="input" />
    </div>
  );
}

function Area({ name, label, defaultValue, rows = 3, required, hint }: { name: string; label: string; defaultValue?: string | null; rows?: number; required?: boolean; hint?: string }) {
  return (
    <div className="sm:col-span-2 lg:col-span-3">
      <label className="label" htmlFor={`f-${name}`}>{label}{required && " *"}</label>
      <textarea id={`f-${name}`} name={name} rows={rows} defaultValue={defaultValue ?? ""} required={required} className="input" />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked: boolean }) {
  return (
    <label className="flex items-center gap-2.5 rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm text-ink-800 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="h-4 w-4 rounded border-ink-300 text-brand-600" />
      {label}
    </label>
  );
}

/** Bearbeitbares Formular der Technik (nur für den verantwortlichen Bearbeiter). */
export function TechnikDataForm({ r }: { r: FullRequest }) {
  return (
    <Card id="antragsdaten">
      <CardHeader icon={<ClipboardList className="h-5 w-5" />} title="Antragsdaten" description="Alle Angaben werden direkt im Antrag gespeichert und für die PDF verwendet – keine Excel-Liste nötig." />
      <CardBody>
        <ActionForm action={updateTechnikDataAction} className="space-y-6">
          <input type="hidden" name="requestId" value={r.id} />
          <input type="hidden" name="version" value={r.version} />

          <Group title="Allgemeine Angaben">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="label" htmlFor="f-category">Fachbereich *</label>
                <select id="f-category" name="category" defaultValue={r.category} required className="input">
                  {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
                </select>
              </div>
              <Input name="clinic" label="Klinik" defaultValue={r.clinic} />
              <Input name="department" label="Abteilung" defaultValue={r.department} required />
              <Input name="costCenter" label="Kostenstelle" defaultValue={r.costCenter} />
              <Input name="requesterName" label="Name des Anforderers" defaultValue={r.requesterName ?? r.applicant.name} />
              <Input name="requesterPhone" label="Telefonnummer" defaultValue={r.requesterPhone ?? r.applicant.phone} />
              <Input name="requestDate" label="Datum" type="date" defaultValue={toDateInput(r.requestDate ?? r.submittedAt)} />
              <Input name="internalOrderNumber" label="Interne Auftragsnummer" defaultValue={r.internalOrderNumber} />
            </div>
          </Group>

          <Group title="Investition">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input name="title" label="Bezeichnung des Investitionsguts" defaultValue={r.title} required span={3} />
              <Area name="description" label="Beschreibung" defaultValue={r.description} required />
              <Area name="justification" label="Begründung" defaultValue={r.justification} required />
              <div className="sm:col-span-2 lg:col-span-3">
                <span className="label">Art der Investition</span>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(Object.keys(INVESTMENT_TYPE_LABELS) as (keyof typeof INVESTMENT_TYPE_LABELS)[]).map((t) => (
                    <label key={t} className="flex items-center gap-2.5 rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                      <input type="radio" name="investmentType" value={t} defaultChecked={r.investmentType === t} className="h-4 w-4 text-brand-600" />
                      {INVESTMENT_TYPE_LABELS[t]}
                    </label>
                  ))}
                </div>
              </div>
              <Input name="location" label="Standort des Geräts" defaultValue={r.location} />
              <Input name="deliveryPoint" label="Anlieferstelle" defaultValue={r.deliveryPoint} />
              <Input name="manufacturer" label="Hersteller" defaultValue={r.manufacturer} />
            </div>
          </Group>

          <Group title="Finanzierung">
            <div className="grid gap-3 sm:grid-cols-3">
              <Check name="fundingOwn" label="Eigenmittel" defaultChecked={r.fundingOwn} />
              <Check name="fundingFlatRate" label="Pauschale Fördermittel" defaultChecked={r.fundingFlatRate} />
              <Check name="fundingIndividual" label="Einzelförderung" defaultChecked={r.fundingIndividual} />
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Input name="pspElement" label="PSP-Element" defaultValue={r.pspElement} />
              <Input name="investPlanNumber" label="Investplan-Nummer" defaultValue={r.investPlanNumber} />
            </div>
          </Group>

          <Group title="Kosten (brutto, €)">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="costInvestment" label="Investitionsgut" defaultValue={money(r.costInvestment)} inputMode="decimal" placeholder="0,00" />
              <Input name="costExternalIt" label="Externe IT-Anbindung" defaultValue={money(r.costExternalIt)} inputMode="decimal" placeholder="0,00" />
              <Input name="costPlanning" label="Externe Planungsleistung" defaultValue={money(r.costPlanning)} inputMode="decimal" placeholder="0,00" />
              <Input name="costProcurement" label="Externe Vergabeleistung" defaultValue={money(r.costProcurement)} inputMode="decimal" placeholder="0,00" />
            </div>
            <p className="hint mt-3">Weitere Kostenpositionen können unten im Bereich „Kostenübersicht“ ergänzt werden. Die Gesamtinvestitionssumme wird automatisch berechnet.</p>
          </Group>

          <Group title="Technische Angaben">
            <div className="grid gap-3 sm:grid-cols-3">
              <Check name="itConnectionRequired" label="IT-Anbindung erforderlich" defaultChecked={r.itConnectionRequired} />
              <Check name="imageTransferRequired" label="Bildübertragung erforderlich" defaultChecked={r.imageTransferRequired} />
              <Check name="coordinationRequired" label="Abstimmung mit weiteren Fachbereichen" defaultChecked={r.coordinationRequired} />
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Area name="coordinationNote" label="Hinweis zur Abstimmung (z. B. IT, Hygiene, Brandschutz)" defaultValue={r.coordinationNote} rows={2} />
            </div>
          </Group>

          <Group title="Angebotsbewertung & Empfehlung">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Area name="fewerOffersReason" label="Begründung, falls weniger als drei Angebote vorliegen" defaultValue={r.fewerOffersReason} rows={2} hint="z. B. Alleinanbieter, Systemkompatibilität, Rahmenvertrag" />
              <Area name="recommendation" label="Fachliche Empfehlung der Technik / Medizintechnik / IT" defaultValue={r.recommendation} rows={4} hint="Pflicht vor der Einreichung zur Freigabe. Bitte begründen Sie die Auswahl des bevorzugten Angebots." />
            </div>
          </Group>

          <div className="sticky bottom-3 z-10 flex justify-end">
            <SubmitButton size="lg" className="shadow-raised" pendingText="Speichern …">Änderungen speichern</SubmitButton>
          </div>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

/** Schreibgeschützte Gesamtansicht der Antragsdaten (Klinikmanagement, Einkauf, gesperrte Anträge). */
export function RequestDataView({ r }: { r: FullRequest }) {
  const Row = ({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) => (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt>{label}</dt>
      <dd>{value || "–"}</dd>
    </div>
  );
  const financing = [r.fundingOwn && "Eigenmittel", r.fundingFlatRate && "Pauschale Fördermittel", r.fundingIndividual && "Einzelförderung"].filter(Boolean).join(", ");
  return (
    <Card id="antragsdaten">
      <CardHeader icon={<ClipboardList className="h-5 w-5" />} title="Antragsdaten" />
      <CardBody className="space-y-8">
        <section>
          <h3 className="mb-4 text-sm font-semibold tracking-wide text-brand-700 uppercase">Allgemeine Angaben</h3>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="Fachbereich" value={CATEGORY_LABELS[r.category]} />
            <Row label="Klinik" value={r.clinic} />
            <Row label="Abteilung" value={r.department} />
            <Row label="Kostenstelle" value={r.costCenter} />
            <Row label="Anforderer" value={`${r.requesterName ?? r.applicant.name}`} />
            <Row label="Telefon" value={r.requesterPhone ?? r.applicant.phone} />
            <Row label="Datum" value={formatDate(r.requestDate ?? r.submittedAt)} />
            <Row label="Interne Auftragsnummer" value={r.internalOrderNumber} />
            <Row label="Dringlichkeit" value={URGENCY_LABELS[r.urgency]} />
            <Row label="Gewünschter Liefertermin" value={formatDate(r.desiredDeliveryDate)} />
          </dl>
        </section>
        <section>
          <h3 className="mb-4 text-sm font-semibold tracking-wide text-brand-700 uppercase">Investition</h3>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="Bezeichnung" value={r.title} wide />
            <Row label="Art der Investition" value={r.investmentType ? INVESTMENT_TYPE_LABELS[r.investmentType] : null} />
            <div className="sm:col-span-2 lg:col-span-3"><dt>Beschreibung</dt><dd>{r.description}</dd></div>
            <div className="sm:col-span-2 lg:col-span-3"><dt>Begründung</dt><dd>{r.justification}</dd></div>
            <Row label="Standort" value={r.location} />
            <Row label="Anlieferstelle" value={r.deliveryPoint} />
            <Row label="Hersteller" value={r.manufacturer} />
            <Row label="Lieferant (bevorzugt)" value={preferredSupplier(r)} />
          </dl>
        </section>
        <section>
          <h3 className="mb-4 text-sm font-semibold tracking-wide text-brand-700 uppercase">Finanzierung</h3>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="Finanzierungsart" value={financing} />
            <Row label="PSP-Element" value={r.pspElement} />
            <Row label="Investplan-Nummer" value={r.investPlanNumber} />
          </dl>
        </section>
        <section>
          <h3 className="mb-4 text-sm font-semibold tracking-wide text-brand-700 uppercase">Technische Angaben</h3>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="IT-Anbindung erforderlich" value={yn(r.itConnectionRequired)} />
            <Row label="Bildübertragung erforderlich" value={yn(r.imageTransferRequired)} />
            <Row label="Abstimmung weitere Fachbereiche" value={yn(r.coordinationRequired)} />
            {r.coordinationNote && <Row label="Hinweis zur Abstimmung" value={r.coordinationNote} wide />}
          </dl>
        </section>
        <section className="rounded-xl bg-brand-50/60 p-4">
          <h3 className="mb-2 text-sm font-semibold tracking-wide text-brand-700 uppercase">Fachliche Empfehlung der Technik / Medizintechnik / IT</h3>
          <p className="text-sm whitespace-pre-line text-ink-900">{r.recommendation || "Noch keine Empfehlung dokumentiert."}</p>
          {r.fewerOffersReason && <p className="mt-3 text-sm text-ink-700"><span className="font-semibold">Begründung &lt; 3 Angebote:</span> {r.fewerOffersReason}</p>}
        </section>
        <p className="flex flex-wrap items-baseline justify-end gap-x-6 gap-y-1 text-sm text-ink-500"><span>Gesamtinvestitionssumme</span><span className="text-lg font-bold text-ink-900 tabular-nums">{formatEuro(totalOf(r))}</span></p>
      </CardBody>
    </Card>
  );
}
