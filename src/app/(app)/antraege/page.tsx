import { firstName } from "@/lib/format";
import { FilePlus2, Inbox, MessageCircleQuestion, Users } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { listRequests } from "@/lib/services/lists";
import { CategorySelect, parseCategory } from "@/components/request/CategoryFilter";
import { STATUS_GROUPS, statusGroup } from "@/lib/workflow/status";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Card, PageHeader, EmptyState, Alert } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { RequestTable } from "@/components/request/RequestTable";
import { PortalNotice } from "@/components/request/PortalNotice";
import { isStaffActor } from "@/lib/permissions";

export const metadata = { title: "Meine Investitionen" };

export default async function MyRequestsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; fachbereich?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const requests = await prisma.investmentRequest.findMany({
    where: { applicantId: user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, number: true, title: true, department: true, status: true, submittedAt: true, createdAt: true, updatedAt: true },
  });
  // Übersicht unter den eigenen Anträgen:
  // Administration, Klinikmanagement und Technik / Medizintechnik / IT sehen alle Anträge,
  // alle anderen die eingereichten Anträge ihrer Fachabteilung (nur lesend).
  const staff = isStaffActor({ id: user.id, role: user.role, isAdmin: user.isAdmin });
  const department = user.department?.trim();
  const group = statusGroup(sp.status);
  const category = parseCategory(sp.fachbereich);
  const q = sp.q?.trim();
  const filters: Prisma.InvestmentRequestWhereInput[] = [
    group ? { status: { in: [...group.statuses] } } : { status: { not: "ENTWURF" } },
    category ? { category } : {},
    q ? { OR: [{ number: { contains: q, mode: "insensitive" } }, { title: { contains: q, mode: "insensitive" } }, { department: { contains: q, mode: "insensitive" } }, { applicant: { name: { contains: q, mode: "insensitive" } } }] } : {},
  ];
  const overview = staff
    ? await listRequests({ AND: filters })
    : department
      ? await listRequests({ AND: [...filters, { applicantId: { not: user.id } }, { applicant: { department: { equals: department, mode: "insensitive" } } }] })
      : [];
  const filtered = Boolean(group || category || q);
  const questions = requests.filter((r) => r.status === "RUECKFRAGE_OFFEN");
  const active = requests.filter((r) => !["ABGESCHLOSSEN", "GELIEFERT", "ABGELEHNT", "AN_EINKAUF_UEBERMITTELT", "BESTELLT", "LIEFERUNG_AUSSTEHEND"].includes(r.status)).length;

  return (
    <>
      <PageHeader title="Meine Investitionen" description={`Hallo ${firstName(user.name)}! Hier sehen Sie jederzeit, wo sich Ihre Investitionswünsche befinden.`} />

      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center">
      <LinkButton href="/antraege/neu" size="lg" className="w-full shrink-0 justify-start gap-4 rounded-2xl py-5 text-lg sm:w-auto sm:pr-10">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><FilePlus2 className="h-5 w-5" /></span>
        <span className="text-left">
          <span className="block">+ Neue Investition beantragen</span>
          <span className="block text-sm font-normal text-brand-100">Dauert nur wenige Minuten</span>
        </span>
      </LinkButton>
      <PortalNotice className="lg:flex-1" />
      </div>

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
          <RequestTable rows={requests} columns={["number", "title", "department", "submittedAt", "status", "updatedAt"]} />
        )}
      </Card>

      <Card className="mt-6" id="alle">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-semibold text-ink-900">{staff ? "Alle Anträge" : `Anträge aus Ihrer Fachabteilung${department ? ` (${department})` : ""}`}</h2>
            <p className="text-sm text-ink-500">{staff ? "Gesamtübersicht aller eingereichten Investitionsanträge." : "Eingereichte Anträge Ihrer Kolleginnen und Kollegen – nur zur Information."}</p>
          </div>
          <span className="text-sm text-ink-500">{overview.length} {filtered ? "gefunden" : "gesamt"}</span>
        </div>
        {!staff && !department ? (
          <EmptyState icon={<Users className="h-7 w-7" />} title="Keine Fachabteilung hinterlegt" description="In Ihrem Benutzerkonto ist keine Fachabteilung eingetragen. Bitte wenden Sie sich an die Administration des InvestPortals." />
        ) : (
          <>
            <form className="flex flex-col gap-2 border-b border-ink-100 px-5 py-4 sm:flex-row sm:flex-wrap sm:px-6" action="/antraege#alle">
              <input name="q" defaultValue={q} placeholder="Suche: Nr., Gegenstand, Abteilung, Name" className="input sm:max-w-xs" aria-label="Suche" />
              <select name="status" defaultValue={group?.key ?? ""} className="input sm:max-w-[13rem]" aria-label="Status">
                <option value="">Alle Status</option>
                {STATUS_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
              </select>
              <CategorySelect value={category} />
              <button className="rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">Filtern</button>
              {filtered && <a href="/antraege#alle" className="self-center px-2 text-sm font-medium text-ink-500 hover:text-ink-800">Zurücksetzen</a>}
            </form>
            {overview.length === 0 ? (
              <EmptyState icon={<Users className="h-7 w-7" />} title="Keine Anträge gefunden" description={filtered ? "Für diese Filter liegen keine Anträge vor." : staff ? "Es liegen noch keine eingereichten Anträge vor." : "Aus Ihrer Fachabteilung liegen derzeit keine weiteren eingereichten Anträge vor."} />
            ) : staff ? (
              <RequestTable rows={overview} columns={["number", "title", "category", "department", "assignee", "status", "total", "updatedAt"]} />
            ) : (
              <RequestTable rows={overview} columns={["number", "title", "category", "applicant", "submittedAt", "status", "updatedAt"]} />
            )}
          </>
        )}
      </Card>
    </>
  );
}
