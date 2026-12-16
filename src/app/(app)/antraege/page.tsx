import { FilePlus2, Inbox, MessageCircleQuestion, Users } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Card, PageHeader, EmptyState, Alert } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { RequestTable } from "@/components/request/RequestTable";
import { PortalNotice } from "@/components/request/PortalNotice";
import { canViewRequest } from "@/lib/permissions";

export const metadata = { title: "Meine Investitionen" };

export default async function MyRequestsPage() {
  const user = await requireUser();
  const requests = await prisma.investmentRequest.findMany({
    where: { applicantId: user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, number: true, title: true, department: true, status: true, submittedAt: true, createdAt: true, updatedAt: true },
  });
  // Eingereichte Anträge von Kolleginnen und Kollegen derselben Fachabteilung (nur lesend)
  const department = user.department?.trim();
  const colleagues = department
    ? (await prisma.investmentRequest.findMany({
        where: { applicantId: { not: user.id }, status: { not: "ENTWURF" }, applicant: { department: { equals: department, mode: "insensitive" } } },
        orderBy: { updatedAt: "desc" },
        select: { id: true, number: true, title: true, department: true, status: true, submittedAt: true, createdAt: true, updatedAt: true, applicantId: true, assigneeId: true, applicant: { select: { name: true, department: true } } },
      })).filter((r) => canViewRequest({ id: user.id, role: user.role, department: user.department }, r)).map(({ applicant, ...r }) => ({ ...r, applicantName: applicant.name }))
    : [];
  const questions = requests.filter((r) => r.status === "RUECKFRAGE_OFFEN");
  const active = requests.filter((r) => !["ABGESCHLOSSEN", "GELIEFERT", "ABGELEHNT"].includes(r.status)).length;

  return (
    <>
      <PageHeader title="Meine Investitionen" description={`Guten Tag, ${user.name}. Hier sehen Sie jederzeit, wo sich Ihre Investitionswünsche befinden.`} />

      <LinkButton href="/antraege/neu" size="lg" className="mb-8 w-full justify-start gap-4 rounded-2xl py-5 text-lg sm:w-auto sm:pr-10">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><FilePlus2 className="h-5 w-5" /></span>
        <span className="text-left">
          <span className="block">+ Neue Investition beantragen</span>
          <span className="block text-sm font-normal text-brand-100">Dauert nur wenige Minuten</span>
        </span>
      </LinkButton>

      <div className="mb-6"><PortalNotice /></div>

      {questions.length > 0 && (
        <div className="mb-6">
          <Alert tone="warning" title={`${questions.length === 1 ? "Eine Rückfrage wartet" : `${questions.length} Rückfragen warten`} auf Ihre Antwort`}>
            <span className="inline-flex items-center gap-1.5"><MessageCircleQuestion className="h-4 w-4" />{questions.map((q) => q.number).join(", ")} – bitte öffnen Sie den Antrag und antworten Sie im Bereich „Nachrichten“.</span>
          </Alert>
        </div>
      )}

      <Card>
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4 sm:px-6">
          <h2 className="font-semibold text-ink-900">Ihre Anträge</h2>
          <span className="text-sm text-ink-500">{requests.length} gesamt · {active} in Bearbeitung</span>
        </div>
        {requests.length === 0 ? (
          <EmptyState icon={<Inbox className="h-7 w-7" />} title="Noch keine Investitionswünsche" description="Sobald Sie einen Investitionswunsch einreichen, können Sie hier den Bearbeitungsstand verfolgen." action={<LinkButton href="/antraege/neu">Neue Investition beantragen</LinkButton>} />
        ) : (
          <RequestTable rows={requests} columns={["number", "title", "department", "submittedAt", "status", "updatedAt"]} simplifiedStatus />
        )}
      </Card>

      <Card className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-semibold text-ink-900">Anträge aus Ihrer Fachabteilung{department ? ` (${department})` : ""}</h2>
            <p className="text-sm text-ink-500">Eingereichte Anträge Ihrer Kolleginnen und Kollegen – nur zur Information.</p>
          </div>
          <span className="text-sm text-ink-500">{colleagues.length} gesamt</span>
        </div>
        {!department ? (
          <EmptyState icon={<Users className="h-7 w-7" />} title="Keine Fachabteilung hinterlegt" description="In Ihrem Benutzerkonto ist keine Fachabteilung eingetragen. Bitte wenden Sie sich an die Administration des InvestPortals." />
        ) : colleagues.length === 0 ? (
          <EmptyState icon={<Users className="h-7 w-7" />} title="Keine weiteren Anträge" description="Aus Ihrer Fachabteilung liegen derzeit keine weiteren eingereichten Anträge vor." />
        ) : (
          <RequestTable rows={colleagues} columns={["number", "title", "applicant", "submittedAt", "status", "updatedAt"]} simplifiedStatus />
        )}
      </Card>
    </>
  );
}
