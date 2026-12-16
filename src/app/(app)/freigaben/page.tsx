import { CheckCircle2 } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { listRequests } from "@/lib/services/lists";
import { Card, EmptyState, PageHeader } from "@/components/ui/Card";
import { RequestTable } from "@/components/request/RequestTable";
import { formatEuro } from "@/lib/format";
import { prisma } from "@/lib/db";

export const metadata = { title: "Offene Freigaben" };

export default async function ApprovalsPage() {
  await requireRole("KLINIKMANAGEMENT");
  const rows = await listRequests({ status: "ZUR_FREIGABE" }, { updatedAt: "asc" });
  // Einreichungsdatum zur Freigabe = letzter Statuswechsel nach ZUR_FREIGABE
  const changes = await prisma.statusChange.findMany({ where: { requestId: { in: rows.map((r) => r.id) }, toStatus: "ZUR_FREIGABE" }, orderBy: { createdAt: "desc" } });
  const submittedForApproval = new Map<string, Date>();
  for (const c of changes) if (!submittedForApproval.has(c.requestId)) submittedForApproval.set(c.requestId, c.createdAt);
  const tableRows = rows.map((r) => ({ ...r, submittedAt: submittedForApproval.get(r.id) ?? r.submittedAt }));
  const sum = rows.reduce((a, r) => a + (r.total ?? 0), 0);

  return (
    <>
      <PageHeader eyebrow="Klinikmanagement" title="Offene Freigaben" description="Alle Investitionsanträge, die auf deine Entscheidung warten. Für die Freigabe genügt eine berechtigte Person." />
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <div className="card p-5"><div className="text-sm text-ink-500">Wartende Anträge</div><div className="mt-1 text-3xl font-bold text-brand-800">{rows.length}</div></div>
        <div className="card p-5"><div className="text-sm text-ink-500">Summe der offenen Anträge</div><div className="mt-1 text-3xl font-bold text-brand-800">{formatEuro(sum)}</div></div>
      </div>
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<CheckCircle2 className="h-7 w-7" />} title="Keine offenen Freigaben" description="Alle Anträge sind entschieden." />
        ) : (
          <RequestTable rows={tableRows} columns={["number", "title", "department", "assignee", "total", "submittedAt"]} submittedLabel="Datum der Einreichung" />
        )}
      </Card>
    </>
  );
}
