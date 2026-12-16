import { CircleCheckBig, CircleDot, FileText, MessageCircleQuestion, Send, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { Card, CardBody, Alert } from "@/components/ui/Card";
import { ApplicantStatusBadge } from "@/components/ui/StatusBadge";
import { ProgressTracker } from "./ProgressTracker";
import { CATEGORY_LABELS, formatDate, formatDateTime, formatEuro, URGENCY_LABELS, toNumber } from "@/lib/format";
import { toApplicantView } from "@/lib/workflow/status";
import type { FullRequest } from "@/lib/services/queries";
import { buttonClass } from "@/components/ui/Button";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { submitDraftAction } from "@/app/actions/requests";

function Fact({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card flex items-start gap-3 p-4">
      <div className="rounded-xl bg-brand-50 p-2.5 text-brand-700">{icon}</div>
      <div className="min-w-0">
        <div className="text-xs font-medium tracking-wide text-ink-500 uppercase">{label}</div>
        <div className="mt-0.5 font-semibold text-ink-900 [&>span]:whitespace-normal">{value}</div>
        {sub && <div className="text-xs text-ink-500">{sub}</div>}
      </div>
    </div>
  );
}

/** Übersichtliche Sicht für Antragsteller – ohne interne Details. */
export function ApplicantOverview({ r }: { r: FullRequest }) {
  const view = toApplicantView(r.status, r.statusBeforeHold);
  const openQuestion = [...r.comments].reverse().find((c) => c.isQuestion && !c.answeredAt);
  const approvedAt = [...r.approvals].reverse().find((a) => a.decision === "FREIGEGEBEN")?.decidedAt ?? null;
  const sentAt = r.statusChanges.find((c) => c.toStatus === "AN_EINKAUF_UEBERMITTELT")?.createdAt ?? null;
  const estimated = toNumber(r.estimatedPrice);

  return (
    <div className="space-y-6">
      {r.status === "ENTWURF" && (
        <Alert tone="info" title="Dieser Antrag ist noch ein Entwurf">
          <div className="mt-2 flex flex-wrap gap-2">
            <Link href={`/antraege/${r.id}/bearbeiten`} className={buttonClass("secondary", "sm")}>Entwurf bearbeiten</Link>
            <ActionForm action={submitDraftAction}>
              <input type="hidden" name="requestId" value={r.id} />
              <SubmitButton size="sm">Jetzt einreichen</SubmitButton>
            </ActionForm>
          </div>
        </Alert>
      )}

      {r.status !== "ENTWURF" && (
        <Card>
          <CardBody className="py-7">
            <ProgressTracker status={r.status} statusBeforeHold={r.statusBeforeHold} />
          </CardBody>
        </Card>
      )}

      {openQuestion && (
        <div className="rounded-2xl border-2 border-warning-300 bg-warning-50 p-5">
          <div className="flex items-start gap-3">
            <MessageCircleQuestion className="mt-0.5 h-6 w-6 shrink-0 text-warning-600" />
            <div>
              <div className="font-semibold text-warning-900">Rückfrage von {openQuestion.author.name} ({formatDateTime(openQuestion.createdAt)})</div>
              <p className="mt-1 whitespace-pre-line text-warning-900">{openQuestion.body}</p>
              <a href="#nachrichten" className={buttonClass("primary", "sm", "mt-3")}>Jetzt antworten</a>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Fact icon={<CircleDot className="h-5 w-5" />} label="Status" value={<ApplicantStatusBadge status={r.status} />} />
        <Fact icon={<Send className="h-5 w-5" />} label="Eingereicht am" value={formatDate(r.submittedAt)} sub={r.submittedAt ? formatDateTime(r.submittedAt) : "noch nicht eingereicht"} />
        <Fact icon={<CircleCheckBig className="h-5 w-5" />} label="Freigegeben" value={approvedAt ? formatDate(approvedAt) : "Noch nicht"} />
        <Fact icon={<ShoppingCart className="h-5 w-5" />} label="An Einkauf übermittelt" value={sentAt ? formatDate(sentAt) : "Noch nicht"} sub={sentAt ? "Beauftragung durch den Einkauf" : undefined} />
      </div>

      <div className={view.rejected ? "rounded-2xl border border-danger-200 bg-danger-50 p-5" : view.onHold ? "rounded-2xl border border-ink-200 bg-ink-50 p-5" : "rounded-2xl border border-brand-200 bg-brand-50/70 p-5"}>
        <div className={view.rejected ? "text-sm font-semibold text-danger-800" : "text-sm font-semibold text-brand-800"}>{view.rejected ? "Ergebnis" : view.onHold ? "Zurückgestellt" : "Nächster Bearbeitungsschritt"}</div>
        <p className="mt-1 text-ink-800">{view.nextStep}</p>
        {r.assignee && !view.rejected && !view.onHold && view.stepIndex >= 1 && view.stepIndex <= 2 && <p className="mt-1 text-sm text-ink-600">Ansprechpartner Technik / Medizintechnik / IT: {r.assignee.name}{r.assignee.phone ? ` · Tel. ${r.assignee.phone}` : ""}</p>}
      </div>

      <Card>
        <CardBody>
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold tracking-wide text-brand-700 uppercase"><FileText className="h-4 w-4" />Was wurde beantragt?</div>
          <dl className="dl-grid">
            <div className="sm:col-span-2"><dt>Bezeichnung</dt><dd className="text-base font-semibold">{r.title}</dd></div>
            <div><dt>Fachbereich</dt><dd>{CATEGORY_LABELS[r.category]}</dd></div>
            <div><dt>Abteilung / Station</dt><dd>{r.department}</dd></div>
            <div><dt>Dringlichkeit</dt><dd>{URGENCY_LABELS[r.urgency]}</dd></div>
            <div className="sm:col-span-2"><dt>Beschreibung</dt><dd>{r.description || "–"}</dd></div>
            <div className="sm:col-span-2"><dt>Begründung</dt><dd>{r.justification || "–"}</dd></div>
            <div><dt>{r.quantity ? "Geschätzter Nettopreis pro Stück" : "Geschätzter Preis"}</dt><dd>{estimated ? formatEuro(estimated) : "–"}{r.quantity ? ` · ${r.quantity} Stück` : ""}</dd></div>
            <div><dt>Gewünschter Liefertermin</dt><dd>{formatDate(r.desiredDeliveryDate)}</dd></div>
          </dl>
        </CardBody>
      </Card>
    </div>
  );
}
