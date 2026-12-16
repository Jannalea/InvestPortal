import { AlertTriangle, CheckCircle2, Circle, CirclePause, CirclePlay, FileSearch, Mail, PackageCheck, RotateCcw, Send, ShieldCheck, ShieldAlert, ThumbsDown, ThumbsUp, Truck, UserCheck, Wrench } from "lucide-react";
import type { SessionUser } from "@/lib/auth/session";
import type { FullRequest } from "@/lib/services/queries";
import { Card, CardBody, CardHeader, Alert } from "@/components/ui/Card";
import { Badge } from "@/components/ui/StatusBadge";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { ConfirmActionDialog } from "@/components/ui/Dialog";
import { buttonClass } from "@/components/ui/Button";
import * as A from "@/app/actions/requests";
import { canPerformAction, canEditTechnikData } from "@/lib/permissions";
import { formatDate, formatDateTime, formatEuro, toDateInput } from "@/lib/format";
import { totalOf, preferredSupplier } from "@/lib/services/snapshot";
import { hasRole } from "@/lib/roles";
import { STATUS_LABELS } from "@/lib/workflow/status";

const actorOf = (u: SessionUser) => ({ id: u.id, role: u.role, isAdmin: u.isAdmin, department: u.department });

/** Arbeitsschritte der Technik */
export function TechnikActions({ r, user, technicians, issues }: { r: FullRequest; user: SessionUser; technicians: { id: string; name: string }[]; issues: string[] }) {
  const a = actorOf(user);
  const can = (x: Parameters<typeof canPerformAction>[0]) => canPerformAction(x, a, r);
  const isAssignee = r.assigneeId === user.id;
  const editable = canEditTechnikData(a, r);
  const hidden = { requestId: r.id };

  const anything = can("TAKE_OVER") || can("ASSIGN") || editable || can("CLOSE");
  if (!anything) return null;

  return (
    <Card>
      <CardHeader icon={<Wrench className="h-5 w-5" />} title="Bearbeitung Technik / Medizintechnik / IT" description={r.assignee ? `Verantwortlich: ${r.assignee.name}` : "Noch kein Bearbeiter zugewiesen"} />
      <CardBody className="space-y-4">
        {can("TAKE_OVER") && (
          <ActionForm action={A.takeOverAction}>
            <input type="hidden" name="requestId" value={r.id} />
            <SubmitButton className="w-full"><UserCheck className="h-4 w-4" />Antrag übernehmen</SubmitButton>
          </ActionForm>
        )}
        {can("ASSIGN") && technicians.length > 0 && (
          <ActionForm action={A.assignAction} className="flex gap-2">
            <input type="hidden" name="requestId" value={r.id} />
            <select name="assigneeId" className="input" aria-label="Bearbeiter zuweisen" defaultValue={r.assigneeId ?? ""} required>
              <option value="" disabled>Bearbeiter zuweisen …</option>
              {technicians.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <SubmitButton variant="secondary">Zuweisen</SubmitButton>
          </ActionForm>
        )}

        {isAssignee && editable && (
          <div className="space-y-2 border-t border-ink-100 pt-4">
            {can("ASK_QUESTION") && (
              <ConfirmActionDialog trigger={<>Rückfrage an Antragsteller</>} triggerVariant="secondary" triggerClassName="w-full" title="Rückfrage stellen" description="Die Rückfrage wird dem Antragsteller angezeigt. Der Status wechselt auf „Rückfrage offen“, bis eine Antwort eingeht." confirmLabel="Rückfrage senden" action={A.askQuestionAction} hidden={hidden} reasonLabel="Ihre Rückfrage" reasonRequired reasonPlaceholder="z. B. Bitte ergänzen Sie die benötigten Abmessungen." />
            )}
            {can("START_OFFERS") && (
              <ActionForm action={A.startOffersAction}>
                <input type="hidden" name="requestId" value={r.id} />
                <SubmitButton variant="secondary" className="w-full">Angebotseinholung starten</SubmitButton>
              </ActionForm>
            )}
            <a href={`/antraege/${r.id}/pdf`} target="_blank" rel="noopener" className={buttonClass("secondary", "md", "w-full")}><FileSearch className="h-4 w-4" />PDF-Vorschau erzeugen</a>
          </div>
        )}

        {isAssignee && can("SUBMIT_FOR_APPROVAL") && (
          <div className="border-t border-ink-100 pt-4">
            <div className="mb-3 text-sm font-semibold text-ink-800">Freigabereife</div>
            <ReadinessList issues={issues} />
            {issues.length === 0 ? (
              <div className="mt-4">
                <ConfirmActionDialog trigger={<><Send className="h-4 w-4" />Zur Freigabe einreichen</>} triggerClassName="w-full" title="Zur Freigabe einreichen" description={<>Der Antrag wird dem Klinikmanagement zur Entscheidung vorgelegt. Ab jetzt sind die Antragsdaten gegen Änderungen gesperrt.<br /><br />Investitionssumme: <strong>{formatEuro(totalOf(r))}</strong></>} confirmLabel="Einreichen" action={A.submitForApprovalAction} hidden={hidden} reasonLabel="Hinweis an das Klinikmanagement (optional)" />
              </div>
            ) : (
              <button type="button" disabled className={buttonClass("primary", "md", "mt-4 w-full")}>Zur Freigabe einreichen</button>
            )}
          </div>
        )}

        {can("CLOSE") && (
          <ActionForm action={A.closeAction}>
            <input type="hidden" name="requestId" value={r.id} />
            <SubmitButton variant="secondary" className="w-full">Vorgang abschließen</SubmitButton>
          </ActionForm>
        )}
      </CardBody>
    </Card>
  );
}

export function ReadinessList({ issues }: { issues: string[] }) {
  if (issues.length === 0) {
    return <div className="flex items-center gap-2 rounded-xl bg-success-50 px-3 py-2.5 text-sm font-medium text-success-800"><CheckCircle2 className="h-4 w-4" />Alle Angaben vollständig</div>;
  }
  return (
    <ul className="space-y-1.5">
      {issues.map((i) => (
        <li key={i} className="flex gap-2 text-sm text-ink-600"><Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning-500" />{i}</li>
      ))}
    </ul>
  );
}

/** Entscheidung durch das Klinikmanagement – eine berechtigte Person genügt. */
export function DecisionPanel({ r, user }: { r: FullRequest; user: SessionUser }) {
  const a = actorOf(user);
  if (!canPerformAction("APPROVE", a, r)) return null;
  const hidden = { requestId: r.id, version: r.version };
  return (
    <Card className="border-brand-200 ring-4 ring-brand-50">
      <CardHeader icon={<ShieldCheck className="h-5 w-5" />} title="Entscheidung" description="Für die Freigabe genügt eine berechtigte Person." />
      <CardBody>
        <div className="mb-5 rounded-xl bg-ink-50 p-4">
          <div className="text-xs font-medium text-ink-500 uppercase">Investitionssumme</div>
          <div className="text-2xl font-bold text-ink-900">{formatEuro(totalOf(r))}</div>
          <div className="mt-1 text-sm text-ink-600">Lieferant: {preferredSupplier(r) ?? "–"}</div>
        </div>
        <div className="grid gap-2">
          <ConfirmActionDialog
            trigger={<><ThumbsUp className="h-4 w-4" />Freigeben</>}
            triggerVariant="success"
            triggerSize="lg"
            triggerClassName="w-full"
            title="Investitionsantrag freigeben"
            description={
              <div className="space-y-3">
                <p>Sie geben den Antrag <strong>{r.number}</strong> „{r.title}“ über <strong>{formatEuro(totalOf(r))}</strong> verbindlich frei.</p>
                <div className="rounded-xl border border-ink-200 bg-ink-50 p-3 text-xs text-ink-600">
                  Dokumentiert werden: {user.name}{user.jobTitle ? ` (${user.jobTitle})` : ""}, Benutzerkennung {user.email}, Datum und Uhrzeit. Auf der finalen PDF erscheint ein Freigabevermerk. Dieser ist keine qualifizierte elektronische Signatur. Der freigegebene Datenstand wird mit einer Prüfsumme gegen nachträgliche Änderungen gesichert.
                </div>
              </div>
            }
            confirmLabel="Verbindlich freigeben"
            confirmVariant="success"
            action={A.approveAction}
            hidden={hidden}
          />
          <ConfirmActionDialog trigger={<><RotateCcw className="h-4 w-4" />Zur Überarbeitung zurückgeben</>} triggerVariant="warning" triggerClassName="w-full" title="Zur Überarbeitung zurückgeben" description="Die Technik / Medizintechnik / IT wird benachrichtigt und kann den Antrag überarbeiten." confirmLabel="Zurückgeben" action={A.returnAction} hidden={hidden} reasonLabel="Begründung" reasonRequired reasonPlaceholder="Was soll überarbeitet werden?" />
          <ConfirmActionDialog trigger={<><ThumbsDown className="h-4 w-4" />Ablehnen</>} triggerVariant="secondary" triggerClassName="w-full text-danger-700" title="Antrag ablehnen" description="Der Antragsteller wird über die Ablehnung und die Begründung informiert." confirmLabel="Ablehnen" confirmVariant="danger" action={A.rejectAction} hidden={hidden} reasonLabel="Begründung" reasonRequired />
        </div>
      </CardBody>
    </Card>
  );
}

/**
 * Zurückstellen / Wieder aktivieren durch das Klinikmanagement.
 * Ausdrücklich keine Ablehnung – der Antrag bleibt dokumentiert.
 */
export function HoldPanel({ r, user }: { r: FullRequest; user: SessionUser }) {
  const a = actorOf(user);
  const hidden = { requestId: r.id, version: r.version };
  if (canPerformAction("REACTIVATE", a, r)) {
    const before = r.statusBeforeHold ? STATUS_LABELS[r.statusBeforeHold] : STATUS_LABELS.EINGEREICHT;
    return (
      <Card>
        <CardHeader icon={<CirclePause className="h-5 w-5" />} title="Zurückgestellt" description="Der Antrag wird vorerst nicht weiterbearbeitet. Das ist keine Ablehnung." />
        <CardBody>
          <ConfirmActionDialog trigger={<><CirclePlay className="h-4 w-4" />Wieder aktivieren</>} triggerClassName="w-full" title="Antrag wieder aktivieren" description={<>Der Antrag kehrt in den Status <strong>„{before}“</strong> zurück. Technik / Medizintechnik / IT und Antragsteller werden benachrichtigt.</>} confirmLabel="Wieder aktivieren" action={A.reactivateAction} hidden={hidden} reasonLabel="Hinweis (optional)" />
        </CardBody>
      </Card>
    );
  }
  if (!canPerformAction("DEFER", a, r)) return null;
  return (
    <Card>
      <CardBody className="space-y-3">
        <p className="text-sm text-ink-600">Keine Investition, die aktuell weiterverfolgt werden soll? Zurückstellen nimmt den Antrag aus der aktiven Bearbeitung – ohne Ablehnung, jederzeit wieder aktivierbar.</p>
        <ConfirmActionDialog
          trigger={<><CirclePause className="h-4 w-4" />Zurückstellen</>}
          triggerVariant="secondary"
          triggerClassName="w-full"
          title="Antrag zurückstellen"
          description={
            <ul className="list-disc space-y-1 pl-5">
              <li>Der Antrag wird aus der aktiven Bearbeitung der Technik / Medizintechnik / IT genommen.</li>
              <li>Die Technik / Medizintechnik / IT erhält eine Benachrichtigung.</li>
              <li>Der Antragsteller sieht „Zurückgestellt“.</li>
              <li>Sie können den Antrag jederzeit wieder aktivieren. Das ist keine Ablehnung.</li>
            </ul>
          }
          confirmLabel="Zurückstellen"
          action={A.deferAction}
          hidden={hidden}
          reasonLabel="Kurze Begründung (optional)"
          reasonPlaceholder="z. B. Aktuell keine Priorität – im nächsten Quartal erneut prüfen."
        />
      </CardBody>
    </Card>
  );
}

export function IntegrityBanner({ status }: { status: { approved: boolean; intact: boolean; approvalHash: string | null } }) {
  if (!status.approved) return null;
  return status.intact ? (
    <div className="flex items-start gap-3 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-900">
      <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
      <div><span className="font-semibold">Freigegebener Datenstand unverändert.</span> Prüfsumme (SHA-256): <code className="text-xs break-all">{status.approvalHash?.slice(0, 24)}…</code></div>
    </div>
  ) : (
    <div className="flex items-start gap-3 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-900" role="alert">
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
      <div><span className="font-semibold">Achtung: Die Antragsdaten weichen vom freigegebenen Stand ab.</span> Maßgeblich ist ausschließlich die freigegebene PDF.</div>
    </div>
  );
}

/** Übermittlung an den Einkauf, Bestellung und Lieferung */
export function PurchasingPanel({ r, user, emailDraft }: { r: FullRequest; user: SessionUser; emailDraft: { to: string; subject: string; body: string } | null }) {
  const a = actorOf(user);
  const can = (x: Parameters<typeof canPerformAction>[0]) => canPerformAction(x, a, r);
  const hidden = { requestId: r.id };
  const purchasingMails = r.emails.filter((e) => e.kind.startsWith("EINKAUF"));
  const failed = purchasingMails.find((e) => e.kind === "EINKAUF_UEBERMITTLUNG" && e.status === "FEHLGESCHLAGEN");
  const sent = purchasingMails.some((e) => e.kind === "EINKAUF_UEBERMITTLUNG" && e.status === "GESENDET");
  const afterSend = ["AN_EINKAUF_UEBERMITTELT", "BESTELLT", "LIEFERUNG_AUSSTEHEND", "GELIEFERT", "ABGESCHLOSSEN"].includes(r.status);
  const canCopy = afterSend && hasRole(user, "TECHNIK", "KLINIKMANAGEMENT");
  const showOrderInfo = ["BESTELLT", "LIEFERUNG_AUSSTEHEND", "GELIEFERT", "ABGESCHLOSSEN"].includes(r.status);

  if (!can("SEND_TO_PURCHASING") && !can("CONFIRM_ORDER") && !can("SET_DELIVERY_DATE") && !can("CONFIRM_DELIVERY") && !showOrderInfo && purchasingMails.length === 0) return null;

  return (
    <Card id="einkauf">
      <CardHeader icon={<Truck className="h-5 w-5" />} title="Einkauf & Bestellung" description="„An Einkauf übermittelt“ ist noch keine Bestellung." />
      <CardBody className="space-y-5">
        {can("SEND_TO_PURCHASING") && emailDraft && (
          <div className="space-y-3">
            {failed && <Alert tone="danger" title="Letzter Versand fehlgeschlagen">{failed.error} ({formatDateTime(failed.updatedAt)}, {failed.attempts} Versuch(e))</Alert>}
            <details className="rounded-xl border border-ink-200 bg-ink-50/60 p-3 text-sm">
              <summary className="cursor-pointer font-medium text-ink-800">E-Mail-Vorschau an {emailDraft.to}</summary>
              <div className="mt-2 text-xs text-ink-500">Betreff: {emailDraft.subject}</div>
              <pre className="mt-2 max-h-64 overflow-auto font-sans text-xs whitespace-pre-wrap text-ink-700">{emailDraft.body}</pre>
              <div className="mt-2 text-xs text-ink-500">Anhang: freigegebener Investitionsantrag (PDF)</div>
            </details>
            <ConfirmActionDialog trigger={<><Mail className="h-4 w-4" />{failed ? "Versand erneut versuchen" : "An Einkauf übermitteln"}</>} triggerClassName="w-full" title="An den Einkauf übermitteln" description="Die E-Mail mit dem freigegebenen Antrag (PDF) wird über den zentralen E-Mail-Service versendet. Der Status wechselt auf „An Einkauf übermittelt“ – dies ist noch keine Bestellung." confirmLabel="Jetzt senden" action={A.sendToPurchasingAction} hidden={{ ...hidden, mode: "initial" }} />
          </div>
        )}

        {sent && !can("SEND_TO_PURCHASING") && (
          <div className="flex items-center gap-2 text-sm text-ink-700"><CheckCircle2 className="h-4 w-4 text-success-600" />An den Einkauf übermittelt</div>
        )}

        {can("CONFIRM_ORDER") && (
          <ActionForm action={A.confirmOrderAction} className="space-y-3 rounded-xl border border-ink-200 p-4">
            <input type="hidden" name="requestId" value={r.id} />
            <div className="text-sm font-semibold text-ink-800">Bestellung bestätigen</div>
            {user.role !== "EINKAUF" && <p className="text-xs text-ink-500">Stellvertretende Erfassung durch die Technik / Medizintechnik / IT – wird als solche dokumentiert.</p>}
            <div><label className="label" htmlFor="orderNumber">Bestellnummer *</label><input id="orderNumber" name="orderNumber" required className="input" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="orderDate">Bestelldatum</label><input id="orderDate" name="orderDate" type="date" defaultValue={toDateInput(new Date())} className="input" /></div>
              <div><label className="label" htmlFor="edd">Liefertermin (vorauss.)</label><input id="edd" name="expectedDeliveryDate" type="date" className="input" /></div>
            </div>
            <SubmitButton className="w-full"><PackageCheck className="h-4 w-4" />Bestellung bestätigen</SubmitButton>
          </ActionForm>
        )}

        {showOrderInfo && (
          <dl className="grid grid-cols-2 gap-3 rounded-xl bg-ink-50 p-4 text-sm">
            <div><dt className="text-xs text-ink-500">Bestellnummer</dt><dd className="font-semibold">{r.orderNumber}</dd></div>
            <div><dt className="text-xs text-ink-500">Bestelldatum</dt><dd className="font-semibold">{formatDate(r.orderDate)}</dd></div>
            <div><dt className="text-xs text-ink-500">Liefertermin</dt><dd className="font-semibold">{formatDate(r.expectedDeliveryDate)}</dd></div>
            <div><dt className="text-xs text-ink-500">Geliefert am</dt><dd className="font-semibold">{formatDate(r.deliveredAt)}</dd></div>
            {r.orderRecordedByTechnik && <div className="col-span-2 text-xs text-ink-500">Bestellung stellvertretend durch die Technik / Medizintechnik / IT erfasst.</div>}
          </dl>
        )}

        {can("SET_DELIVERY_DATE") && (
          <ActionForm action={A.setDeliveryDateAction} className="flex items-end gap-2">
            <input type="hidden" name="requestId" value={r.id} />
            <div className="flex-1"><label className="label" htmlFor="sdd">Voraussichtlicher Liefertermin</label><input id="sdd" name="expectedDeliveryDate" type="date" required defaultValue={toDateInput(r.expectedDeliveryDate)} className="input" /></div>
            <SubmitButton variant="secondary">Speichern</SubmitButton>
          </ActionForm>
        )}

        {can("CONFIRM_DELIVERY") && (
          <ActionForm action={A.confirmDeliveryAction} className="flex items-end gap-2">
            <input type="hidden" name="requestId" value={r.id} />
            <div className="flex-1"><label className="label" htmlFor="dlv">Lieferdatum</label><input id="dlv" name="deliveredAt" type="date" defaultValue={toDateInput(new Date())} className="input" /></div>
            <SubmitButton variant="success">Lieferung bestätigen</SubmitButton>
          </ActionForm>
        )}

        {purchasingMails.length > 0 && (
          <div className="border-t border-ink-100 pt-4">
            <div className="mb-2 text-sm font-semibold text-ink-800">Versandprotokoll</div>
            <ul className="space-y-2">
              {purchasingMails.map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-ink-800">{m.isDuplicateCopy ? "Kopie (keine neue Bestellung)" : "Übermittlung an Einkauf"}</div>
                    <div className="text-ink-500">{formatDateTime(m.sentAt ?? m.updatedAt)} · an {m.actualTo || "–"}{m.testMode ? " · Testmodus" : ""}</div>
                    {m.error && <div className="text-danger-700">{m.error}</div>}
                  </div>
                  <Badge tone={m.status === "GESENDET" ? "success" : m.status === "FEHLGESCHLAGEN" ? "danger" : "warning"}>{m.status === "GESENDET" ? "gesendet" : m.status === "FEHLGESCHLAGEN" ? "fehlgeschlagen" : "ausstehend"}</Badge>
                </li>
              ))}
            </ul>
            {canCopy && (
              <div className="mt-3">
                <ConfirmActionDialog trigger={<><AlertTriangle className="h-4 w-4" />Kopie erneut senden</>} triggerVariant="ghost" triggerSize="sm" title="Kopie an den Einkauf senden" description="Es wird eine als „KOPIE – KEINE NEUE BESTELLUNG“ gekennzeichnete E-Mail versendet. Der Status ändert sich nicht." confirmLabel="Kopie senden" action={A.sendToPurchasingAction} hidden={{ ...hidden, mode: "copy" }} />
              </div>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
