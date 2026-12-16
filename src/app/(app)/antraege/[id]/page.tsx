import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, FileSearch } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { getRequestForUser, integrityStatus, purchasingMail, readinessIssues } from "@/lib/services/requests";
import { NotFoundError } from "@/lib/services/errors";
import { canEditTechnikData, canUploadDocument, canViewInternal, isStaffActor } from "@/lib/permissions";
import { Alert } from "@/components/ui/Card";
import { StatusBadge, ApplicantStatusBadge } from "@/components/ui/StatusBadge";
import { buttonClass } from "@/components/ui/Button";
import { ApplicantOverview } from "@/components/request/ApplicantOverview";
import { Comments } from "@/components/request/Comments";
import { Documents } from "@/components/request/Documents";
import { ApplicantHistory, StaffHistory } from "@/components/request/History";
import { RequestDataView, TechnikDataForm } from "@/components/request/RequestData";
import { CostsCard, OffersCard } from "@/components/request/OffersAndCosts";
import { DecisionPanel, HoldPanel, IntegrityBanner, PurchasingPanel, SubmitForApprovalFooter, TechnikActions } from "@/components/request/Panels";
import { ProgressTracker } from "@/components/request/ProgressTracker";
import { formatDate, formatEuro, URGENCY_LABELS } from "@/lib/format";
import { totalOf } from "@/lib/services/snapshot";
import { Card, CardBody } from "@/components/ui/Card";
import { hasRole } from "@/lib/roles";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await prisma.investmentRequest.findUnique({ where: { id }, select: { number: true } });
  return { title: r?.number ?? "Antrag" };
}

export default async function RequestDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ eingereicht?: string; entwurf?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const r = await getRequestForUser(id, user).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });

  const actor = { id: user.id, role: user.role, isAdmin: user.isAdmin, department: user.department };
  const staffView = canViewInternal(actor, r);
  const isApplicant = r.applicantId === user.id;
  const banner = sp.eingereicht ? (
    <Alert tone="success" title={`Vielen Dank! Ihr Antrag ${r.number} wurde eingereicht.`}>Die Technik / Medizintechnik / IT wurde informiert. Den Bearbeitungsstand sehen Sie jederzeit auf dieser Seite und unter „Meine Investitionen“.</Alert>
  ) : sp.entwurf ? (
    <Alert tone="info" title="Entwurf gespeichert.">Sie können den Entwurf jederzeit bearbeiten und einreichen.</Alert>
  ) : null;

  // ------------------------------------------------------------------ Antragsteller-Sicht
  if (!staffView) {
    return (
      <div className="space-y-6">
        <Header r={r} simplified back="/antraege" />
        {banner}
        {!isApplicant && <Alert tone="info" title="Antrag aus Ihrer Fachabteilung">Gestellt von {r.applicant.name}. Sie können den Bearbeitungsstand einsehen; Nachrichten und Dokumente ergänzt die antragstellende Person.</Alert>}
        <ApplicantOverview r={r} />
        <div className="grid gap-6 xl:grid-cols-5">
          <div className="space-y-6 xl:col-span-3">
            <Comments request={r} currentUserId={user.id} showInternal={false} canWrite={isApplicant && r.status !== "ENTWURF" && r.status !== "ABGELEHNT" && r.status !== "ABGESCHLOSSEN"} canWriteInternal={false} awaitingAnswer={r.status === "RUECKFRAGE_OFFEN"} />
            <Documents request={r} showInternal={false} canUpload={canUploadDocument(actor, r)} actor={actor} />
          </div>
          <div className="xl:col-span-2"><ApplicantHistory request={r} /></div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------ Fachpersonal-Sicht
  const editable = canEditTechnikData(actor, r);
  const technicians = hasRole(user, "TECHNIK") ? await prisma.user.findMany({ where: { active: true, OR: [{ role: "TECHNIK" }, { isAdmin: true }] }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [];
  const issues = readinessIssues(r);
  const integrity = integrityStatus(r);
  const showPdfPreview = hasRole(user, "TECHNIK", "KLINIKMANAGEMENT") && !integrity.approved;
  const lastDecision = [...r.approvals].reverse()[0];
  const hasSignature = hasRole(user, "KLINIKMANAGEMENT") ? Boolean((await prisma.user.findUnique({ where: { id: user.id }, select: { signatureKey: true } }))?.signatureKey) : false;

  return (
    <div className="space-y-6">
      <Header r={r} back={hasRole(user, "KLINIKMANAGEMENT") ? "/freigaben" : hasRole(user, "TECHNIK") ? "/technik" : "/antraege"} />
      {banner}
      <IntegrityBanner status={integrity} />
      {r.status === "UEBERARBEITUNG_ERFORDERLICH" && lastDecision?.decision === "ZURUECKGEGEBEN" && (
        <Alert tone="warning" title={`Zur Überarbeitung zurückgegeben von ${lastDecision.userName} am ${formatDate(lastDecision.decidedAt)}`}>{lastDecision.reason}</Alert>
      )}
      {r.status === "ABGELEHNT" && lastDecision?.decision === "ABGELEHNT" && (
        <Alert tone="danger" title={`Abgelehnt von ${lastDecision.userName} am ${formatDate(lastDecision.decidedAt)}`}>{lastDecision.reason}</Alert>
      )}
      {r.status === "ZURUECKGESTELLT" && <Alert tone="info" title="Zurückgestellt durch Klinikmanagement">Der Antrag wird vorerst nicht weiterbearbeitet. Das ist keine Ablehnung – das Klinikmanagement kann ihn jederzeit wieder aktivieren.</Alert>}
      {r.status === "RUECKFRAGE_OFFEN" && <Alert tone="warning" title="Rückfrage offen">Es wird auf eine Antwort des Antragstellers gewartet.</Alert>}

      <Card>
        <CardBody className="py-6"><ProgressTracker status={r.status} statusBeforeHold={r.statusBeforeHold} /></CardBody>
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          {editable ? <TechnikDataForm r={r} /> : <RequestDataView r={r} />}
          {/* Kosten stehen im Formular; weitere Kostenpositionen gibt es nur noch bei älteren Anträgen */}
          {r.costPositions.length > 0 && <CostsCard r={r} editable={editable} />}
          <OffersCard r={r} editable={editable} />
          <SubmitForApprovalFooter r={r} user={user} issues={issues} />
          {hasRole(user, "KLINIKMANAGEMENT") && r.status === "ZUR_FREIGABE" && (
            <Card>
              <div className="flex items-center justify-between border-b border-ink-100 px-6 py-4">
                <h2 className="font-semibold text-ink-900">PDF-Vorschau Investitionsantrag</h2>
                <a href={`/antraege/${r.id}/pdf`} target="_blank" rel="noopener" className="text-sm font-medium text-brand-700 hover:underline">In neuem Fenster öffnen</a>
              </div>
              <iframe src={`/antraege/${r.id}/pdf`} title="PDF-Vorschau" className="h-[720px] w-full rounded-b-2xl" />
            </Card>
          )}
          <Comments request={r} currentUserId={user.id} showInternal canWrite={r.status !== "ABGESCHLOSSEN"} canWriteInternal={isStaffActor(actor)} awaitingAnswer={isApplicant && r.status === "RUECKFRAGE_OFFEN"} />
          <StaffHistory request={r} />
        </div>
        <aside className="space-y-6">
          <DecisionPanel r={r} user={user} hasSignature={hasSignature} />
          <HoldPanel r={r} user={user} />
          <TechnikActions r={r} user={user} technicians={technicians} issues={issues} />
          <PurchasingPanel r={r} user={user} mail={purchasingMail(r)} />
          <Card>
            <CardBody className="space-y-3 text-sm">
              <div className="flex justify-between gap-2"><span className="text-ink-500">Antragsteller</span><span className="text-right font-medium">{r.applicant.name}</span></div>
              <div className="flex justify-between gap-2"><span className="text-ink-500">E-Mail</span><span className="truncate text-right">{r.applicant.email}</span></div>
              <div className="flex justify-between gap-2"><span className="text-ink-500">Bearbeiter</span><span className="text-right font-medium">{r.assignee?.name ?? "–"}</span></div>
              <div className="flex justify-between gap-2"><span className="text-ink-500">Dringlichkeit</span><span className="text-right font-medium">{URGENCY_LABELS[r.urgency]}</span></div>
              <div className="flex justify-between gap-2"><span className="text-ink-500">Eingereicht</span><span className="text-right">{formatDate(r.submittedAt)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-ink-500">Summe</span><span className="text-right font-bold">{formatEuro(totalOf(r))}</span></div>
              {showPdfPreview && (
                <a href={`/antraege/${r.id}/pdf`} target="_blank" rel="noopener" className={buttonClass("secondary", "sm", "mt-2 w-full")}><FileSearch className="h-4 w-4" />PDF-Vorschau</a>
              )}
            </CardBody>
          </Card>
          <Documents request={r} showInternal canUpload={canUploadDocument(actor, r)} actor={actor} />
        </aside>
      </div>
    </div>
  );
}

function Header({ r, simplified, back }: { r: Awaited<ReturnType<typeof getRequestForUser>>; simplified?: boolean; back: string }) {
  return (
    <div>
      <Link href={back} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 hover:text-ink-800"><ArrowLeft className="h-4 w-4" />Zurück zur Übersicht</Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="font-mono text-sm font-semibold text-brand-600">{r.number}</div>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight break-words text-ink-900 sm:text-3xl">{r.title || "(ohne Bezeichnung)"}</h1>
          <p className="mt-1 text-sm text-ink-500">{r.department} · angelegt am {formatDate(r.createdAt)} · zuletzt aktualisiert {formatDate(r.updatedAt)}</p>
        </div>
        <div className="shrink-0">{simplified ? <ApplicantStatusBadge status={r.status} /> : <StatusBadge status={r.status} />}</div>
      </div>
    </div>
  );
}
