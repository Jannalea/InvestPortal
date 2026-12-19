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
import { SENT_TO_PURCHASING_STATUSES, STATUS_LABELS } from "@/lib/workflow/status";
import { PurchasingMailButton } from "./PurchasingMailButton";
import { CostCenterField, PspField } from "@/components/ui/CatalogFields";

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
              <ConfirmActionDialog trigger={<>Rückfrage an Antragsteller</>} triggerVariant="secondary" triggerClassName="w-full" title="Rückfrage stellen" description="Die Rückfrage wird dem Antragsteller angezeigt. Der Status wechselt auf „Rückfrage offen“, bis eine Antwort eingeht." confirmLabel="Rückfrage senden" action={A.askQuestionAction} hidden={hidden} reasonLabel="Deine Rückfrage" reasonRequired reasonPlaceholder="z. B. Bitte ergänze die benötigten Abmessungen." />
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

/**
 * „Zur Freigabe einreichen“ zusätzlich unten unter Formular und Angeboten,
 * damit der Bearbeiter nach dem Ausfüllen nicht wieder nach oben scrollen muss.
 */
export function SubmitForApprovalFooter({ r, user, issues }: { r: FullRequest; user: SessionUser; issues: string[] }) {
  const a = actorOf(user);
  if (r.assigneeId !== user.id || !canPerformAction("SUBMIT_FOR_APPROVAL", a, r)) return null;
  return (
    <Card id="einreichen">
      <CardBody className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="mb-2 text-sm font-semibold text-ink-800">Freigabereife</div>
            <ReadinessList issues={issues} />
            <p className="mt-2 text-xs text-ink-500">Bitte vorher „Änderungen speichern“ – eingereicht wird der gespeicherte Stand.</p>
          </div>
          <div className="sm:w-64">
            {issues.length === 0 ? (
              <ConfirmActionDialog trigger={<><Send className="h-4 w-4" />Zur Freigabe einreichen</>} triggerClassName="w-full" title="Zur Freigabe einreichen" description={<>Der Antrag wird dem Klinikmanagement zur Entscheidung vorgelegt. Ab jetzt sind die Antragsdaten gegen Änderungen gesperrt.<br /><br />Investitionssumme: <strong>{formatEuro(totalOf(r))}</strong></>} confirmLabel="Einreichen" action={A.submitForApprovalAction} hidden={{ requestId: r.id }} reasonLabel="Hinweis an das Klinikmanagement (optional)" />
            ) : (
              <button type="button" disabled className={buttonClass("primary", "md", "w-full")}>Zur Freigabe einreichen</button>
            )}
          </div>
        </div>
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
export function DecisionPanel({ r, user, hasSignature }: { r: FullRequest; user: SessionUser; hasSignature: boolean }) {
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
        {!hasSignature && (
          <div className="mb-4"><Alert tone="info">Du hast noch keine Unterschrift hinterlegt. <a href="/unterschrift" className="font-semibold underline">Jetzt hinterlegen</a></Alert></div>
        )}
        <div className="grid gap-2">
          <ConfirmActionDialog
            trigger={<><ThumbsUp className="h-4 w-4" />Freigeben</>}
            triggerVariant="success"
            triggerSize="lg"
            triggerClassName="w-full"
            title="Investitionsantrag freigeben"
            description={
              <div className="space-y-3">
                <p>Du gibst den Antrag <strong>{r.number}</strong> „{r.title}“ über <strong>{formatEuro(totalOf(r))}</strong> verbindlich frei.</p>
                <div className="rounded-xl border border-ink-200 bg-ink-50 p-3 text-xs text-ink-600">
                  Dokumentiert werden: {user.name}{user.jobTitle ? ` (${user.jobTitle})` : ""}, Benutzerkennung {user.email}, Datum und Uhrzeit. In der Investitionsanforderung (Abschnitt d) werden das heutige Datum und {hasSignature ? "deine hinterlegte Unterschrift" : `„gez. ${user.name}“`} eingetragen. Das ist keine qualifizierte elektronische Signatur. Der freigegebene Datenstand wird mit einer Prüfsumme gegen nachträgliche Änderungen gesichert.
                </div>
              </div>
            }
            confirmLabel="Verbindlich freigeben"
            confirmVariant="success"
            action={A.approveAction}
            hidden={hidden}
            wide
          >
            <fieldset className="mb-2 rounded-xl border border-ink-200 p-4">
              <legend className="px-1 text-sm font-semibold text-ink-800">Kontierung prüfen</legend>
              <p className="mb-3 text-xs text-ink-500">Kostenstelle und PSP-Element kannst du vor der Freigabe noch ändern. Änderungen werden im Verlauf dokumentiert und in die PDF übernommen.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <CostCenterField idPrefix="km" defaultValue={r.costCenter} required />
                <PspField idPrefix="km" project={r.pspProject} element={r.pspElement} />
              </div>
            </fieldset>
          </ConfirmActionDialog>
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
              <li>Du kannst den Antrag jederzeit wieder aktivieren. Das ist keine Ablehnung.</li>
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
export function PurchasingPanel({ r, user, mail }: { r: FullRequest; user: SessionUser; mail: { to: string; subject: string; body: string } }) {
  const sent = SENT_TO_PURCHASING_STATUSES.includes(r.status);
  if (r.status !== "FREIGEGEBEN" && !sent) return null;
  const canMail = hasRole(user, "TECHNIK", "KLINIKMANAGEMENT");
  const sentChange = [...r.statusChanges].reverse().find((c) => c.toStatus === "AN_EINKAUF_UEBERMITTELT");

  return (
    <Card id="einkauf">
      <CardHeader icon={<Truck className="h-5 w-5" />} title="Übermittlung an den Einkauf" description="„An Einkauf senden“ öffnet die E-Mail mit dem freigegebenen PDF in Outlook – du versendest sie selbst." />
      <CardBody className="space-y-4">
        {sent ? (
          <div className="flex items-start gap-2 text-sm text-ink-700">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-600" />
            <span>An Einkauf übermittelt{sentChange ? <> am {formatDateTime(sentChange.createdAt)} durch {sentChange.user?.name ?? "–"}</> : null}</span>
          </div>
        ) : (
          <p className="text-sm text-ink-600">Der Antrag ist freigegeben. Öffne die vorbereitete E-Mail mit dem freigegebenen Antrag (PDF) als Anhang und sende sie in Outlook ab.</p>
        )}
        <details className="rounded-xl border border-ink-200 bg-ink-50/60 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-ink-800">E-Mail-Vorschau</summary>
          <div className="mt-2 text-xs text-ink-500">An: {mail.to}</div>
          <div className="mt-1 text-xs text-ink-500">Betreff: {mail.subject}</div>
          <pre className="mt-2 font-sans text-xs whitespace-pre-wrap text-ink-700">{mail.body}</pre>
          <div className="mt-2 text-xs text-ink-500">Anhang: freigegebener Investitionsantrag (PDF)</div>
        </details>
        {canMail && <PurchasingMailButton requestId={r.id} alreadySent={sent} />}
        {canMail && !sent && <p className="text-xs text-ink-500">Mit dem Öffnen wechselt der Status auf „An Einkauf übermittelt“. Das Portal versendet selbst keine E-Mail.</p>}
      </CardBody>
    </Card>
  );
}
