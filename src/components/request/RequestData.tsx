import { ClipboardList } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { updateTechnikDataAction } from "@/app/actions/requests";
import { ANLIEFERSTELLE_LABELS, CATEGORY_KEYS, CATEGORY_LABELS, formatDate, formatEuro, INVESTMENT_TYPE_LABELS, PRUEF_ABTEILUNG_LABELS, SERVICE_LABELS, toDateInput, toNumber, URGENCY_LABELS } from "@/lib/format";
import { DepartmentInput } from "@/components/ui/DepartmentInput";
import { SHAREPOINT_THRESHOLD } from "@/lib/rules";
import type { FullRequest } from "@/lib/services/queries";
import { totalOf } from "@/lib/services/snapshot";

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

function Radios<K extends string>({ name, labels, value, legend, children }: { name: string; labels: Record<K, string>; value: K | null; legend: string; children?: React.ReactNode }) {
  return (
    <div className="sm:col-span-2 lg:col-span-3">
      <span className="label">{legend}</span>
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(labels) as K[]).map((k) => (
          <label key={k} className="flex items-center gap-2.5 rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name={name} value={k} defaultChecked={value === k} className="h-4 w-4 text-brand-600" />
            {labels[k]}
          </label>
        ))}
        {children}
      </div>
    </div>
  );
}

function preferred(r: FullRequest) {
  return r.offers.find((o) => o.id === r.preferredOfferId) ?? null;
}

/** Bearbeitbares Formular der Technik (nur für den verantwortlichen Bearbeiter) – Aufbau wie das AGH-Formular „Investitionsanforderung“. */
export function TechnikDataForm({ r }: { r: FullRequest }) {
  const offer = preferred(r);
  const total = totalOf(r);
  return (
    <Card id="antragsdaten">
      <CardHeader icon={<ClipboardList className="h-5 w-5" />} title="Investitionsanforderung" description="Aufbau und Felder wie das AGH-Formular „Investitionsanforderung“. Die PDF wird direkt aus diesen Angaben erzeugt." />
      <CardBody>
        <ActionForm action={updateTechnikDataAction} className="space-y-6">
          <input type="hidden" name="requestId" value={r.id} />
          <input type="hidden" name="version" value={r.version} />

          <Group title="a) Beschaffungsanfrage">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input name="clinic" label="Klinik" defaultValue={r.clinic} />
              <DepartmentInput label="(Fach-)Abteilung" defaultValue={r.department} hint={false} />
              <Input name="costCenter" label="Kostenstelle" defaultValue={r.costCenter} />
              <Input name="requesterName" label="Name Anforderer" defaultValue={r.requesterName ?? r.applicant.name} />
              <Input name="requesterPhone" label="Tel/Fax-Nr." defaultValue={r.requesterPhone ?? r.applicant.phone} />
              <Input name="requestDate" label="Datum" type="date" defaultValue={toDateInput(r.requestDate ?? r.submittedAt)} />
              <Input name="title" label="Bezeichnung des Investitionsguts (für Listen und E-Mail-Betreff)" defaultValue={r.title} required span={3} />
              <Area name="description" label="1. Definition Investitionsgut" defaultValue={r.description} required />
              <Area name="justification" label="2. Begründung Beschaffungsanfrage" defaultValue={r.justification} required />
            </div>
          </Group>

          <Group title="b) Inhaltliche Prüfung">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Radios name="checkingDepartment" legend="1. Prüfende Abteilung bzw. Gesellschaft" labels={PRUEF_ABTEILUNG_LABELS} value={r.checkingDepartment}>
                <input name="checkingDepartmentOther" defaultValue={r.checkingDepartmentOther ?? ""} className="input max-w-xs" placeholder="bei Sonstige: welche?" aria-label="Prüfende Abteilung – Sonstige" />
              </Radios>
              <Radios name="investmentType" legend="2. Investitionsform" labels={INVESTMENT_TYPE_LABELS} value={r.investmentType} />
              <Input name="investPlanNumber" label="Investplan-Nr." defaultValue={r.investPlanNumber} />
              <Input name="investPlanSum" label="Investplan-Summe (€)" defaultValue={money(r.investPlanSum)} inputMode="decimal" placeholder="0,00" />
              <div className="sm:col-span-2 lg:col-span-3 rounded-xl bg-ink-50 p-4 text-sm">
                <div className="mb-2 font-semibold text-ink-800">3. Angebot <span className="font-normal text-ink-500">– aus dem bevorzugten Angebot (Bereich „Angebote“)</span></div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <div><span className="text-xs text-ink-500">Name (Rahmenvertrags-)Lieferant</span><div className="font-medium">{offer?.supplier ?? "–"}</div></div>
                  <div><span className="text-xs text-ink-500">Angebotsnummer</span><div className="font-medium">{offer?.offerNumber ?? "–"}</div></div>
                  <div><span className="text-xs text-ink-500">Angebotssumme brutto</span><div className="font-medium">{offer ? formatEuro(toNumber(offer.price) ?? 0) : "–"}</div></div>
                </div>
              </div>
              <Input name="sharepointId" label={`Investitionen ab 100 T€: Antrags-ID (Sharepoint)${total >= SHAREPOINT_THRESHOLD ? " *" : ""}`} defaultValue={r.sharepointId} span={2} />
              <Radios name="serviceBy" legend="4. Serviceleistung durch (nach Ende der Gewährleistung)" labels={SERVICE_LABELS} value={r.serviceBy} />
              <Radios name="deliveryPointType" legend="5. Anlieferstelle" labels={ANLIEFERSTELLE_LABELS} value={r.deliveryPointType}>
                <input name="deliveryPoint" defaultValue={r.deliveryPoint ?? ""} className="input max-w-xs" placeholder="bei Sonstige: wo?" aria-label="Anlieferstelle – Sonstige" />
              </Radios>
            </div>
          </Group>

          <Group title="c) Finanzielle Prüfung">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input name="pspElement" label="Innenauftrag oder Unter-PSP-Element" defaultValue={r.pspElement} />
              <Input name="ledgerAccount" label="Sachkonto" defaultValue={r.ledgerAccount} />
              <Input name="controllingEditor" label="Bearbeiter" defaultValue={r.controllingEditor} />
              <div className="sm:col-span-2 lg:col-span-3">
                <span className="label">ROI-Berechnung erfolgt</span>
                <div className="flex gap-2">
                  {(["ja", "nein"] as const).map((v) => (
                    <label key={v} className="flex items-center gap-2.5 rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                      <input type="radio" name="roiCalculated" value={v} defaultChecked={r.roiCalculated === (v === "ja")} className="h-4 w-4 text-brand-600" />
                      {v}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </Group>

          <details className="rounded-xl border border-ink-200 p-4 open:pb-6">
            <summary className="cursor-pointer text-sm font-semibold text-ink-800">Weitere interne Angaben <span className="font-normal text-ink-500">(nicht Teil des AGH-Formulars – für Dashboard, Kosten und Freigabe)</span></summary>
            <div className="mt-5 space-y-6">
              <Group title="Zuordnung">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="label" htmlFor="f-category">Fachbereich *</label>
                    <select id="f-category" name="category" defaultValue={r.category} required className="input">
                      {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
                    </select>
                  </div>
                  <Input name="internalOrderNumber" label="Interne Auftragsnummer" defaultValue={r.internalOrderNumber} />
                  <Input name="location" label="Standort des Geräts" defaultValue={r.location} />
                  <Input name="manufacturer" label="Hersteller" defaultValue={r.manufacturer} />
                </div>
              </Group>
              <Group title="Finanzierung">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Check name="fundingOwn" label="Eigenmittel" defaultChecked={r.fundingOwn} />
                  <Check name="fundingFlatRate" label="Pauschale Fördermittel" defaultChecked={r.fundingFlatRate} />
                  <Check name="fundingIndividual" label="Einzelförderung" defaultChecked={r.fundingIndividual} />
                </div>
              </Group>
              <Group title="Kosten (brutto, €)">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input name="costInvestment" label="Investitionsgut" defaultValue={money(r.costInvestment)} inputMode="decimal" placeholder="0,00" />
                  <Input name="costExternalIt" label="Externe IT-Anbindung" defaultValue={money(r.costExternalIt)} inputMode="decimal" placeholder="0,00" />
                  <Input name="costPlanning" label="Externe Planungsleistung" defaultValue={money(r.costPlanning)} inputMode="decimal" placeholder="0,00" />
                  <Input name="costProcurement" label="Externe Vergabeleistung" defaultValue={money(r.costProcurement)} inputMode="decimal" placeholder="0,00" />
                </div>
                <p className="hint mt-3">Weitere Kostenpositionen im Bereich „Kostenübersicht“. Die Gesamtinvestitionssumme wird automatisch berechnet.</p>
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
            </div>
          </details>

          <div className="sticky bottom-3 z-10 flex justify-end">
            <SubmitButton size="lg" className="shadow-raised" pendingText="Speichern …">Änderungen speichern</SubmitButton>
          </div>
        </ActionForm>
      </CardBody>
    </Card>
  );
}

/** Schreibgeschützte Gesamtansicht der Antragsdaten (Klinikmanagement, gesperrte Anträge) – Aufbau wie das AGH-Formular. */
export function RequestDataView({ r }: { r: FullRequest }) {
  const Row = ({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) => (
    <div className={wide ? "sm:col-span-2 lg:col-span-3" : undefined}>
      <dt>{label}</dt>
      <dd className="whitespace-pre-line">{value || "–"}</dd>
    </div>
  );
  const H = ({ children }: { children: React.ReactNode }) => <h3 className="mb-4 text-sm font-semibold tracking-wide text-brand-700 uppercase">{children}</h3>;
  const offer = preferred(r);
  const financing = [r.fundingOwn && "Eigenmittel", r.fundingFlatRate && "Pauschale Fördermittel", r.fundingIndividual && "Einzelförderung"].filter(Boolean).join(", ");
  const other = (label: string, text: string | null) => (text ? `${label}: ${text}` : label);
  return (
    <Card id="antragsdaten">
      <CardHeader icon={<ClipboardList className="h-5 w-5" />} title="Investitionsanforderung" />
      <CardBody className="space-y-8">
        <section>
          <H>a) Beschaffungsanfrage</H>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="Klinik" value={r.clinic} />
            <Row label="(Fach-)Abteilung" value={r.department} />
            <Row label="Kostenstelle" value={r.costCenter} />
            <Row label="Name Anforderer" value={r.requesterName ?? r.applicant.name} />
            <Row label="Tel/Fax-Nr." value={r.requesterPhone ?? r.applicant.phone} />
            <Row label="Datum" value={formatDate(r.requestDate ?? r.submittedAt)} />
            <Row label="Bezeichnung" value={r.title} wide />
            <Row label="1. Definition Investitionsgut" value={r.description} wide />
            <Row label="2. Begründung Beschaffungsanfrage" value={r.justification} wide />
          </dl>
        </section>
        <section>
          <H>b) Inhaltliche Prüfung</H>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="1. Prüfende Abteilung bzw. Gesellschaft" value={r.checkingDepartment ? (r.checkingDepartment === "SONSTIGE" ? other("Sonstige", r.checkingDepartmentOther) : PRUEF_ABTEILUNG_LABELS[r.checkingDepartment]) : null} />
            <Row label="2. Investitionsform" value={r.investmentType ? INVESTMENT_TYPE_LABELS[r.investmentType] : null} />
            <Row label="Investplan-Nr. / -Summe" value={[r.investPlanNumber, r.investPlanSum !== null ? formatEuro(toNumber(r.investPlanSum) ?? 0) : null].filter(Boolean).join(" / ")} />
            <Row label="3. Lieferant" value={offer?.supplier} />
            <Row label="Angebotsnummer" value={offer?.offerNumber} />
            <Row label="Angebotssumme brutto" value={offer ? formatEuro(toNumber(offer.price) ?? 0) : null} />
            <Row label="Antrags-ID (Sharepoint)" value={r.sharepointId} />
            <Row label="4. Serviceleistung durch" value={r.serviceBy ? SERVICE_LABELS[r.serviceBy] : null} />
            <Row label="5. Anlieferstelle" value={r.deliveryPointType ? (r.deliveryPointType === "SONSTIGE" ? other("Sonstige", r.deliveryPoint) : ANLIEFERSTELLE_LABELS[r.deliveryPointType]) : r.deliveryPoint} />
          </dl>
        </section>
        <section>
          <H>c) Finanzielle Prüfung</H>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="Innenauftrag oder Unter-PSP-Element" value={r.pspElement} />
            <Row label="Sachkonto" value={r.ledgerAccount} />
            <Row label="ROI-Berechnung erfolgt" value={r.roiCalculated === null ? null : r.roiCalculated ? "ja" : "nein"} />
            <Row label="Bearbeiter" value={r.controllingEditor} />
          </dl>
        </section>
        <section>
          <H>Weitere interne Angaben</H>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="Fachbereich" value={CATEGORY_LABELS[r.category]} />
            <Row label="Dringlichkeit" value={URGENCY_LABELS[r.urgency]} />
            <Row label="Gewünschter Liefertermin" value={formatDate(r.desiredDeliveryDate)} />
            <Row label="Interne Auftragsnummer" value={r.internalOrderNumber} />
            <Row label="Standort" value={r.location} />
            <Row label="Hersteller" value={r.manufacturer} />
            <Row label="Finanzierungsart" value={financing} />
            <Row label="IT-Anbindung / Bildübertragung" value={`${yn(r.itConnectionRequired)} / ${yn(r.imageTransferRequired)}`} />
            <Row label="Abstimmung weitere Fachbereiche" value={r.coordinationRequired ? `Ja${r.coordinationNote ? ` – ${r.coordinationNote}` : ""}` : "Nein"} />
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
