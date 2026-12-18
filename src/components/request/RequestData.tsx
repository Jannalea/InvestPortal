import { ClipboardList } from "lucide-react";
import { Alert, Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { updateTechnikDataAction } from "@/app/actions/requests";
import { CATEGORY_KEYS, CATEGORY_LABELS, formatDate, formatEuro, toDateInput, toNumber, URGENCY_LABELS } from "@/lib/format";
import { DepartmentInput } from "@/components/ui/DepartmentInput";
import { CostCenterField, PspField } from "@/components/ui/CatalogFields";
import { formatCostCenter } from "@/config/costCenters";
import { MIN_INVESTMENT, SERVITY_HINT, sumMoney } from "@/lib/rules";
import { COST_ROWS, FUNDING_COLUMNS, INTERNAL_COST_ROWS, columnSums, effectiveSplit, type CostSplit } from "@/lib/costs";
import type { FullRequest } from "@/lib/services/queries";
import { supplierAndManufacturer, totalOf } from "@/lib/services/snapshot";

const money = (v: unknown) => {
  const n = toNumber(v as never);
  return n === null ? "" : n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
const yn = (b: boolean) => (b ? "ja" : "nein");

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

function YesNo({ name, label, value, children }: { name: string; label: string; value: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-b border-ink-100 py-3 last:border-b-0 sm:flex-row sm:items-center sm:gap-4">
      <span className="text-sm text-ink-800 sm:w-96">{label}</span>
      <div className="flex gap-2">
        {(["nein", "ja"] as const).map((v) => (
          <label key={v} className="flex items-center gap-2 rounded-xl border border-ink-200 px-3 py-1.5 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name={name} value={v} defaultChecked={value === (v === "ja")} className="h-4 w-4 text-brand-600" />
            {v}
          </label>
        ))}
      </div>
      {children}
    </div>
  );
}

function preferred(r: FullRequest) {
  return r.offers.find((o) => o.id === r.preferredOfferId) ?? null;
}

function splitOf(r: FullRequest): CostSplit {
  return effectiveSplit(r.costSplit, {
    costInvestment: toNumber(r.costInvestment), costExternalIt: toNumber(r.costExternalIt), costPlanning: toNumber(r.costPlanning), costProcurement: toNumber(r.costProcurement),
    fundingOwn: r.fundingOwn, fundingFlatRate: r.fundingFlatRate, fundingIndividual: r.fundingIndividual,
  });
}

function internalSum(r: FullRequest) {
  return sumMoney(INTERNAL_COST_ROWS.map(({ key }) => toNumber(r[key])));
}

const TH = "px-2 py-2 text-left text-xs font-semibold text-ink-600";
const cell = "px-1.5 py-1.5";

/** Bearbeitbares Formular der Technik (nur für den verantwortlichen Bearbeiter) – Aufbau und Felder wie „Bedarfsmeldung / Investitionsanforderung“. */
export function TechnikDataForm({ r }: { r: FullRequest }) {
  const offer = preferred(r);
  const split = splitOf(r);
  const sums = columnSums(split);
  const total = totalOf(r);
  const unitPrice = toNumber(r.estimatedPrice);
  return (
    <Card id="antragsdaten">
      <CardHeader icon={<ClipboardList className="h-5 w-5" />} title="Bedarfsmeldung / Investitionsanforderung" description="Aufbau und Felder wie das Formular „Bedarfsmeldung / Investitionsanforderung“. Die PDF (mit angehängtem Angebot) wird direkt aus diesen Angaben erzeugt." />
      <CardBody>
        <ActionForm action={updateTechnikDataAction} className="space-y-6">
          <input type="hidden" name="requestId" value={r.id} />
          <input type="hidden" name="version" value={r.version} />

          <Group title="Ansprechpartner">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="label" htmlFor="f-category">Ansprechpartner (Fachbereich) *</label>
                <select id="f-category" name="category" defaultValue={r.category} required className="input">
                  {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
                </select>
              </div>
            </div>
          </Group>

          <Group title="Anfordernde Stelle / Standort des Gerätes">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input name="clinic" label="Klinik / Standort" defaultValue={r.clinic} />
              <DepartmentInput label="Fachabteilung (Standort)" defaultValue={r.department} hint={false} />
              <Input name="location" label="Standort des Gerätes (z. B. Raum)" defaultValue={r.location} />
              <Input name="requestDate" label="Datum" type="date" defaultValue={toDateInput(r.requestDate ?? r.submittedAt)} />
              <Input name="requesterName" label="Anforderer" defaultValue={r.requesterName ?? r.applicant.name} />
              <Input name="requesterPhone" label="Telefon" defaultValue={r.requesterPhone ?? r.applicant.phone} />
              <CostCenterField defaultValue={r.costCenter} required />
              <PspField project={r.pspProject} element={r.pspElement} />
              <Input name="internalOrderNumber" label="CAFM-Auftragsnr." defaultValue={r.internalOrderNumber} />
              <Input name="deliveryPoint" label="Anlieferung" defaultValue={r.deliveryPoint} />
              <Input name="investPlanNumber" label="Investplan-Nr." defaultValue={r.investPlanNumber} />
            </div>
            <p className="hint mt-3">Klinik, Fachabteilung und Standort des Gerätes erscheinen in der PDF gemeinsam im Feld „Klinik / Standort“.</p>
          </Group>

          <Group title="Angefordertes Gerät">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input name="title" label="Geräteart" defaultValue={r.title} required span={3} />
              <div className="sm:col-span-2 lg:col-span-1">
                <span className="label">Lieferant <span className="font-normal text-ink-500">(aus dem bevorzugten Angebot)</span></span>
                <div className="input bg-ink-50 text-ink-700">{offer?.supplier ?? "–"}</div>
              </div>
              <Input name="manufacturer" label="Hersteller (falls abweichend)" defaultValue={r.manufacturer} span={2} />
              <Area name="justification" label="Begründung" defaultValue={r.justification} required />
            </div>

            <div className="mt-5 space-y-2 rounded-xl border border-ink-200 p-4">
              <label className="flex flex-wrap items-center gap-2.5 text-sm">
                <input type="radio" name="investmentType" value="ERSATZBESCHAFFUNG" defaultChecked={r.investmentType === "ERSATZBESCHAFFUNG"} className="h-4 w-4 text-brand-600" />
                Ersatzbeschaffung für Gerätenummer:
                <input name="replacedDeviceNumber" defaultValue={r.replacedDeviceNumber ?? ""} className="input max-w-xs" aria-label="Gerätenummer des zu ersetzenden Geräts" />
              </label>
              <div className="text-sm">
                <span className="font-medium text-ink-800">Zusätzliches Gerät:</span>
                <div className="mt-2 flex flex-wrap gap-2 pl-4">
                  <label className="flex items-center gap-2.5 rounded-xl border border-ink-200 px-3 py-1.5 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                    <input type="radio" name="investmentType" value="NEUANSCHAFFUNG" defaultChecked={r.investmentType === "NEUANSCHAFFUNG"} className="h-4 w-4 text-brand-600" /> Neu
                  </label>
                  <label className="flex items-center gap-2.5 rounded-xl border border-ink-200 px-3 py-1.5 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                    <input type="radio" name="investmentType" value="ERWEITERUNG" defaultChecked={r.investmentType === "ERWEITERUNG"} className="h-4 w-4 text-brand-600" /> Erweiterung eines vorhandenen Systems
                  </label>
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-ink-200 px-4 py-1">
              <YesNo name="itConnectionRequired" label="IT Anbindung erforderlich" value={r.itConnectionRequired}>
                <input name="itTicketNumber" defaultValue={r.itTicketNumber ?? ""} placeholder="Ticketnummer" aria-label="Ticketnummer" className="input max-w-56" />
              </YesNo>
              <YesNo name="imageTransferRequired" label="Bildübertragung erforderlich/muss angepasst werden" value={r.imageTransferRequired} />
              <YesNo name="reprocessingCoordinationRequired" label="Abstimmung mit der Aufbereitung erforderlich" value={r.reprocessingCoordinationRequired} />
              <YesNo name="mpeCoordinationRequired" label="Abstimmung MPE erforderlich" value={r.mpeCoordinationRequired} />
              <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
                <span className="text-sm text-ink-800 sm:w-96">Angebotsnummer Gerät <span className="text-ink-500">(aus dem bevorzugten Angebot)</span></span>
                <span className="text-sm font-medium">{offer?.offerNumber ?? "–"}</span>
              </div>
            </div>
          </Group>

          <Group title="Kosten (€)">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-sm">
                <thead>
                  <tr className="border-b border-ink-200"><th className={TH} />{FUNDING_COLUMNS.map((c) => <th key={c} className={TH}>{c}</th>)}</tr>
                </thead>
                <tbody>
                  {COST_ROWS.map(({ key, label }) => (
                    <tr key={key} className="border-b border-ink-100">
                      <td className="px-2 py-1.5 text-ink-800">{label}</td>
                      {[0, 1, 2].map((c) => (
                        <td key={c} className={cell}>
                          <input name={`cost_${key}_${c}`} defaultValue={money(split[key][c])} inputMode="decimal" placeholder="0,00" aria-label={`${label} – ${FUNDING_COLUMNS[c]}`} className="input text-right tabular-nums" />
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="border-b border-ink-200 font-semibold">
                    <td className="px-2 py-2">Summe</td>
                    {sums.map((v, i) => <td key={i} className="px-3 py-2 text-right tabular-nums">{formatEuro(v)}</td>)}
                  </tr>
                  <tr>
                    <td className="px-2 py-2 font-semibold">Investitionssumme gesamt</td>
                    <td colSpan={3} className="px-3 py-2 text-right text-base font-bold text-brand-800 tabular-nums">{formatEuro(total)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {INTERNAL_COST_ROWS.map(({ key, label }) => (
                <Input key={key} name={key} label={label} defaultValue={money(r[key])} inputMode="decimal" placeholder="0,00" />
              ))}
            </div>
            <p className="mt-3 flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="text-ink-500">Summen werden beim Speichern automatisch berechnet.</span>
              <span><span className="text-ink-600">Gesamtsumme AEL-Konzern </span><span className="font-bold text-ink-900 tabular-nums">{formatEuro(internalSum(r))}</span></span>
            </p>
          </Group>

          {unitPrice !== null && unitPrice < MIN_INVESTMENT && <Alert tone="warning" title="Unter 1.000 € netto pro Stück: kein Investitionsantrag">{SERVITY_HINT}</Alert>}

          <Group title="Freigabe der Geräteauswahl">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input name="deviceSelectionSite" label="Standort" defaultValue={r.deviceSelectionSite} />
              <Input name="deviceSelectionCentral" label="Zentrale" defaultValue={r.deviceSelectionCentral} />
            </div>
            <p className="hint mt-3">„Klinik-GF/GD: Freigabe zur Beschaffung“ (Datum und Unterschrift) wird bei der Freigabe durch die Klinikleitung automatisch eingetragen.</p>
          </Group>

          <Group title="Angebotsbewertung & Empfehlung (intern, nicht Teil des Formulars)">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input name="estimatedPrice" label="Nettopreis pro Stück (€)" defaultValue={money(r.estimatedPrice)} inputMode="decimal" placeholder="0,00" />
              <Input name="quantity" label="Stückzahl" type="number" defaultValue={String(r.quantity ?? 1)} />
              <p className="hint self-end">Investitionen erst ab 1.000 € netto pro Stück – darunter Antrag im Servity. Pflicht vor der Einreichung zur Freigabe.</p>
              <Area name="fewerOffersReason" label="Begründung, falls ab 5.000 € Angebotspreis (netto) weniger als drei Angebote vorliegen" defaultValue={r.fewerOffersReason} rows={2} hint="z. B. Alleinanbieter, Systemkompatibilität, Rahmenvertrag" />
              <Area name="recommendation" label="Fachliche Empfehlung der Technik / Medizintechnik / IT (optional)" defaultValue={r.recommendation} rows={4} hint="z. B. Begründung für die Auswahl des bevorzugten Angebots." />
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

/** Schreibgeschützte Gesamtansicht der Antragsdaten (Klinikmanagement, gesperrte Anträge) – Aufbau wie das Formular. */
export function RequestDataView({ r }: { r: FullRequest }) {
  const Row = ({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) => (
    <div className={wide ? "sm:col-span-2 lg:col-span-3" : undefined}>
      <dt>{label}</dt>
      <dd className="whitespace-pre-line">{value || "–"}</dd>
    </div>
  );
  const H = ({ children }: { children: React.ReactNode }) => <h3 className="mb-4 text-sm font-semibold tracking-wide text-brand-700 uppercase">{children}</h3>;
  const offer = preferred(r);
  const split = splitOf(r);
  const sums = columnSums(split);
  const total = totalOf(r);
  const type =
    r.investmentType === "ERSATZBESCHAFFUNG" ? `Ersatzbeschaffung für Gerätenummer: ${r.replacedDeviceNumber ?? "–"}`
    : r.investmentType === "NEUANSCHAFFUNG" ? "Zusätzliches Gerät: Neu"
    : r.investmentType === "ERWEITERUNG" ? "Zusätzliches Gerät: Erweiterung eines vorhandenen Systems"
    : null;
  return (
    <Card id="antragsdaten">
      <CardHeader icon={<ClipboardList className="h-5 w-5" />} title="Bedarfsmeldung / Investitionsanforderung" description={`Ansprechpartner: ${CATEGORY_LABELS[r.category]}`} />
      <CardBody className="space-y-8">
        <section>
          <H>Anfordernde Stelle / Standort des Gerätes</H>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="Klinik / Standort" value={[r.clinic, r.department, r.location].filter(Boolean).join(", ")} wide />
            <Row label="Datum" value={formatDate(r.requestDate ?? r.submittedAt)} />
            <Row label="Anforderer" value={r.requesterName ?? r.applicant.name} />
            <Row label="Kostenstelle" value={formatCostCenter(r.costCenter)} />
            <Row label="Telefon" value={r.requesterPhone ?? r.applicant.phone} />
            <Row label="PSP-Element" value={[r.pspElement, r.pspProject].filter(Boolean).join(" – ") || null} />
            <Row label="CAFM-Auftragsnr." value={r.internalOrderNumber} />
            <Row label="Anlieferung" value={r.deliveryPoint} />
            <Row label="Investplan-Nr." value={r.investPlanNumber} />
          </dl>
        </section>
        <section>
          <H>Angefordertes Gerät</H>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="Geräteart" value={r.title} wide />
            <Row label="Lieferant/Hersteller" value={supplierAndManufacturer(offer?.supplier ?? null, r.manufacturer)} wide />
            <Row label="Begründung" value={r.justification} wide />
            {r.description && r.description !== r.title && <Row label="Weitere Beschreibung des Antragstellers (nicht im Formular)" value={r.description} wide />}
            <Row label="Art" value={type} wide />
            <Row label="IT Anbindung erforderlich" value={`${yn(r.itConnectionRequired)}${r.itTicketNumber ? ` – Ticketnummer: ${r.itTicketNumber}` : ""}`} />
            <Row label="Bildübertragung erforderlich/muss angepasst werden" value={yn(r.imageTransferRequired)} />
            <Row label="Abstimmung mit der Aufbereitung erforderlich" value={yn(r.reprocessingCoordinationRequired)} />
            <Row label="Abstimmung MPE erforderlich" value={yn(r.mpeCoordinationRequired)} />
            <Row label="Angebotsnummer Gerät" value={offer?.offerNumber} />
          </dl>
        </section>
        <section>
          <H>Kosten</H>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-sm">
              <thead><tr className="border-b border-ink-200"><th className={TH} />{FUNDING_COLUMNS.map((c) => <th key={c} className={`${TH} text-right`}>{c}</th>)}</tr></thead>
              <tbody>
                {COST_ROWS.map(({ key, label }) => (
                  <tr key={key} className="border-b border-ink-100">
                    <td className="px-2 py-2 text-ink-800">{label}</td>
                    {split[key].map((v, i) => <td key={i} className="px-2 py-2 text-right tabular-nums">{v === null ? "" : formatEuro(v)}</td>)}
                  </tr>
                ))}
                <tr className="border-b border-ink-200 font-semibold"><td className="px-2 py-2">Summe</td>{sums.map((v, i) => <td key={i} className="px-2 py-2 text-right tabular-nums">{formatEuro(v)}</td>)}</tr>
                <tr><td className="px-2 py-2 font-semibold">Investitionssumme gesamt</td><td colSpan={3} className="px-2 py-2 text-right text-base font-bold text-brand-800 tabular-nums">{formatEuro(total)}</td></tr>
                {INTERNAL_COST_ROWS.map(({ key, label }) => (
                  <tr key={key} className="border-t border-ink-100"><td className="px-2 py-2 text-ink-800">{label}</td><td colSpan={3} className="px-2 py-2 text-right tabular-nums">{toNumber(r[key]) === null ? "" : formatEuro(toNumber(r[key]))}</td></tr>
                ))}
                <tr className="border-t border-ink-200"><td className="px-2 py-2 font-semibold">Gesamtsumme AEL-Konzern</td><td colSpan={3} className="px-2 py-2 text-right font-bold tabular-nums">{formatEuro(internalSum(r))}</td></tr>
              </tbody>
            </table>
          </div>
        </section>
        <section>
          <H>Freigabe der Geräteauswahl</H>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label="Standort" value={r.deviceSelectionSite} />
            <Row label="Zentrale" value={r.deviceSelectionCentral} />
          </dl>
        </section>
        <section>
          <H>Weitere Angaben (intern)</H>
          <dl className="dl-grid lg:grid-cols-3">
            <Row label={r.quantity ? "Nettopreis pro Stück (geschätzt)" : "Geschätzter Preis"} value={toNumber(r.estimatedPrice) !== null ? formatEuro(toNumber(r.estimatedPrice)) : null} />
            <Row label="Stückzahl" value={r.quantity ? String(r.quantity) : null} />
            <Row label="Dringlichkeit" value={URGENCY_LABELS[r.urgency]} />
            <Row label="Gewünschter Liefertermin" value={formatDate(r.desiredDeliveryDate)} />
          </dl>
        </section>
        <section className="rounded-xl bg-brand-50/60 p-4">
          <h3 className="mb-2 text-sm font-semibold tracking-wide text-brand-700 uppercase">Fachliche Empfehlung der Technik / Medizintechnik / IT</h3>
          <p className="text-sm whitespace-pre-line text-ink-900">{r.recommendation || "Noch keine Empfehlung dokumentiert."}</p>
          {r.fewerOffersReason && <p className="mt-3 text-sm text-ink-700"><span className="font-semibold">Begründung &lt; 3 Angebote:</span> {r.fewerOffersReason}</p>}
        </section>
      </CardBody>
    </Card>
  );
}
