import type { Prisma } from "@/generated/prisma/client";
import type { RequestStatus } from "@/generated/prisma/enums";
import { requireRole } from "@/lib/auth/session";
import { listRequests } from "@/lib/services/lists";
import { Card, EmptyState, PageHeader } from "@/components/ui/Card";
import { RequestTable } from "@/components/request/RequestTable";
import { STATUS_LABELS } from "@/lib/workflow/status";
import { CategorySelect, parseCategory } from "@/components/request/CategoryFilter";

export const metadata = { title: "Alle Anträge" };

export default async function AllRequestsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; fachbereich?: string }> }) {
  await requireRole("KLINIKMANAGEMENT", "TECHNIK");
  const { status, q, fachbereich } = await searchParams;
  const category = parseCategory(fachbereich);
  const where: Prisma.InvestmentRequestWhereInput = {
    AND: [
      { status: status && status in STATUS_LABELS ? (status as RequestStatus) : { not: "ENTWURF" } },
      category ? { category } : {},
      q ? { OR: [{ number: { contains: q, mode: "insensitive" } }, { title: { contains: q, mode: "insensitive" } }, { department: { contains: q, mode: "insensitive" } }] } : {},
    ],
  };
  const rows = await listRequests(where);
  return (
    <>
      <PageHeader title="Alle Anträge" description="Gesamtübersicht aller eingereichten Investitionsanträge – filterbar nach Fachbereich und Status." />
      <Card>
        <form className="flex flex-col gap-2 border-b border-ink-100 px-5 py-4 sm:flex-row sm:px-6" action="/alle">
          <input name="q" defaultValue={q} placeholder="Suche: Nr., Gegenstand, Abteilung" className="input sm:max-w-xs" aria-label="Suche" />
          <select name="status" defaultValue={status ?? ""} className="input sm:max-w-xs" aria-label="Status">
            <option value="">Alle Status</option>
            {Object.entries(STATUS_LABELS).filter(([k]) => k !== "ENTWURF").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <CategorySelect value={category} />
          <button className="rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">Filtern</button>
        </form>
        {rows.length === 0 ? <EmptyState title="Keine Anträge gefunden" /> : <RequestTable rows={rows} columns={["number", "title", "category", "department", "assignee", "status", "total", "updatedAt"]} />}
      </Card>
    </>
  );
}
