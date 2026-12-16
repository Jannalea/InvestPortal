import { Calculator, FileText, Star, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader, Alert } from "@/components/ui/Card";
import { Badge } from "@/components/ui/StatusBadge";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { addCostPositionAction, addOfferAction, removeCostPositionAction, removeOfferAction, setPreferredOfferAction } from "@/app/actions/requests";
import { formatDate, formatEuro, toNumber } from "@/lib/format";
import { REQUIRED_OFFER_COUNT } from "@/lib/rules";
import { totalOf } from "@/lib/services/snapshot";
import type { FullRequest } from "@/lib/services/queries";
import { cn } from "@/lib/cn";

export function OffersCard({ r, editable }: { r: FullRequest; editable: boolean }) {
  const prices = r.offers.map((o) => toNumber(o.price) ?? 0);
  const min = prices.length ? Math.min(...prices) : null;
  const missing = Math.max(0, REQUIRED_OFFER_COUNT - r.offers.length);

  return (
    <Card id="angebote">
      <CardHeader
        icon={<FileText className="h-5 w-5" />}
        title="Angebote"
        description={`${r.offers.length} von ${REQUIRED_OFFER_COUNT} Vergleichsangeboten`}
        actions={<div className="flex gap-1">{Array.from({ length: REQUIRED_OFFER_COUNT }).map((_, i) => <span key={i} className={cn("h-2 w-8 rounded-full", i < r.offers.length ? "bg-brand-600" : "bg-ink-200")} />)}</div>}
      />
      <CardBody>
        {missing > 0 && r.offers.length > 0 && !r.fewerOffersReason && (
          <div className="mb-4"><Alert tone="warning">Es fehlen {missing} Vergleichsangebot(e). Bitte weitere Angebote erfassen oder im Feld „Begründung, falls weniger als drei Angebote vorliegen“ begründen.</Alert></div>
        )}
        {r.offers.length === 0 ? (
          <p className="text-sm text-ink-500">Noch keine Angebote erfasst.</p>
        ) : (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="table-base min-w-[600px]">
              <thead>
                <tr><th>Lieferant</th><th>Angebotsnr.</th><th>Datum</th><th className="text-right">Preis (brutto)</th><th>Dok.</th>{editable && <th className="text-right">Auswahl</th>}</tr>
              </thead>
              <tbody>
                {r.offers.map((o) => {
                  const preferred = r.preferredOfferId === o.id;
                  const price = toNumber(o.price) ?? 0;
                  return (
                    <tr key={o.id} className={preferred ? "bg-success-50/60" : undefined}>
                      <td className="font-medium text-ink-900">
                        {o.supplier}
                        {preferred && <Badge tone="success" className="ml-2">bevorzugt</Badge>}
                      </td>
                      <td className="text-ink-600">{o.offerNumber ?? "–"}</td>
                      <td className="text-ink-600 tabular-nums">{formatDate(o.offerDate)}</td>
                      <td className="text-right font-semibold tabular-nums">
                        {formatEuro(price)}
                        {r.offers.length > 1 && price === min && <div className="text-[11px] font-normal text-ink-500">günstigstes Angebot</div>}
                      </td>
                      <td>{o.document ? <a href={`/dokumente/${o.document.id}`} target="_blank" rel="noopener" className="text-sm text-brand-700 hover:underline">öffnen</a> : <span className="text-sm text-ink-400">–</span>}</td>
                      {editable && <td className="text-right">
                        {(
                          <div className="flex justify-end gap-1">
                            <ActionForm action={setPreferredOfferAction}>
                              <input type="hidden" name="requestId" value={r.id} />
                              <input type="hidden" name="offerId" value={preferred ? "" : o.id} />
                              <SubmitButton variant={preferred ? "secondary" : "ghost"} size="sm" title={preferred ? "Auswahl aufheben" : "Als bevorzugtes Angebot wählen"}><Star className={cn("h-4 w-4", preferred && "fill-warning-400 text-warning-500")} /><span className="hidden 2xl:inline">{preferred ? "Aufheben" : "Bevorzugen"}</span><span className="sr-only 2xl:hidden">{preferred ? "Auswahl aufheben" : "Bevorzugen"}</span></SubmitButton>
                            </ActionForm>
                            <ActionForm action={removeOfferAction}>
                              <input type="hidden" name="requestId" value={r.id} />
                              <input type="hidden" name="offerId" value={o.id} />
                              <SubmitButton variant="ghost" size="sm" title="Angebot entfernen"><Trash2 className="h-4 w-4" /><span className="sr-only">Angebot entfernen</span></SubmitButton>
                            </ActionForm>
                          </div>
                        )}
                      </td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {editable && (
          <p className="mt-3 text-xs text-ink-500">Hinweis: Das bevorzugte Angebot wird bewusst manuell gewählt. Das System wählt nicht automatisch das günstigste Angebot.</p>
        )}
        {editable && (
          <ActionForm action={addOfferAction} resetOnSuccess className="mt-5 rounded-xl border border-ink-200 bg-ink-50/50 p-4">
            <input type="hidden" name="requestId" value={r.id} />
            <div className="mb-3 text-sm font-semibold text-ink-800">Angebot hinzufügen</div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="lg:col-span-2"><label className="label" htmlFor="o-supplier">Lieferant *</label><input id="o-supplier" name="supplier" required className="input" /></div>
              <div><label className="label" htmlFor="o-number">Angebotsnummer</label><input id="o-number" name="offerNumber" className="input" /></div>
              <div><label className="label" htmlFor="o-date">Angebotsdatum</label><input id="o-date" name="offerDate" type="date" className="input" /></div>
              <div><label className="label" htmlFor="o-price">Angebotspreis (€) *</label><input id="o-price" name="price" required inputMode="decimal" className="input" placeholder="0,00" /></div>
              <div className="sm:col-span-2 lg:col-span-2"><label className="label" htmlFor="o-file">Dokument</label><input id="o-file" name="file" type="file" accept=".pdf,image/*,.doc,.docx,.xls,.xlsx" className="block w-full text-sm text-ink-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand-700 file:shadow-xs" /></div>
              <div className="flex items-end"><SubmitButton className="w-full">Angebot speichern</SubmitButton></div>
            </div>
          </ActionForm>
        )}
      </CardBody>
    </Card>
  );
}

export function CostsCard({ r, editable }: { r: FullRequest; editable: boolean }) {
  const rows = [
    { label: "Investitionsgut", amount: toNumber(r.costInvestment) },
    { label: "Externe IT-Anbindung", amount: toNumber(r.costExternalIt) },
    { label: "Externe Planungsleistung", amount: toNumber(r.costPlanning) },
    { label: "Externe Vergabeleistung", amount: toNumber(r.costProcurement) },
  ];
  return (
    <Card id="kosten">
      <CardHeader icon={<Calculator className="h-5 w-5" />} title="Kostenübersicht" description="Gesamtsumme wird automatisch berechnet." />
      <CardBody>
        <table className="w-full text-sm">
          <tbody className="divide-y divide-ink-100">
            {rows.map((c) => (
              <tr key={c.label}><td className="py-2.5 text-ink-700">{c.label}</td><td className="py-2.5 text-right tabular-nums">{formatEuro(c.amount)}</td><td className="w-10" /></tr>
            ))}
            {r.costPositions.map((p) => (
              <tr key={p.id}>
                <td className="py-2.5 text-ink-700">{p.label}</td>
                <td className="py-2.5 text-right tabular-nums">{formatEuro(toNumber(p.amount))}</td>
                <td className="w-10 text-right">
                  {editable && (
                    <ActionForm action={removeCostPositionAction}>
                      <input type="hidden" name="requestId" value={r.id} />
                      <input type="hidden" name="positionId" value={p.id} />
                      <SubmitButton variant="ghost" size="sm"><Trash2 className="h-4 w-4" /><span className="sr-only">Entfernen</span></SubmitButton>
                    </ActionForm>
                  )}
                </td>
              </tr>
            ))}
            <tr className="border-t-2 border-ink-200">
              <td className="pt-3 font-semibold text-ink-900">Gesamtinvestitionssumme</td>
              <td className="pt-3 text-right text-lg font-bold text-brand-800 tabular-nums">{formatEuro(totalOf(r))}</td>
              <td />
            </tr>
          </tbody>
        </table>
        {editable && (
          <ActionForm action={addCostPositionAction} resetOnSuccess className="mt-5 flex flex-col gap-3 rounded-xl border border-ink-200 bg-ink-50/50 p-4 sm:flex-row sm:items-end">
            <input type="hidden" name="requestId" value={r.id} />
            <div className="flex-1"><label className="label" htmlFor="c-label">Weitere Kostenposition</label><input id="c-label" name="label" required className="input" placeholder="z. B. Montage, Schulung, Bauliche Maßnahme" /></div>
            <div className="sm:w-40"><label className="label" htmlFor="c-amount">Betrag (€)</label><input id="c-amount" name="amount" required inputMode="decimal" className="input" placeholder="0,00" /></div>
            <SubmitButton variant="secondary">Hinzufügen</SubmitButton>
          </ActionForm>
        )}
      </CardBody>
    </Card>
  );
}
