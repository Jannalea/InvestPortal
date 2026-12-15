import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDate, formatEuro } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/workflow/status";
import { totalOf } from "@/lib/services/snapshot";
import type { RequestStatus } from "@/generated/prisma/enums";

export const metadata = { title: "Investitionsdashboard" };

const DAY = 86_400_000;

/** Einfache horizontale Balken (eine Serie, ein Farbton, Werte als Text) */
function Bars({ items, format }: { items: { label: string; value: number; href?: string }[]; format: (v: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm" title={`${i.label}: ${format(i.value)}`}>
          <span className="truncate text-ink-700">{i.href ? <Link href={i.href} className="hover:underline">{i.label}</Link> : i.label}</span>
          <span className="h-3 rounded-r bg-ink-100"><span className="block h-3 rounded-r bg-brand-600" style={{ width: `${Math.max(2, (i.value / max) * 100)}%` }} /></span>
          <span className="text-right font-semibold text-ink-900 tabular-nums">{format(i.value)}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function DashboardPage() {
  await requireRole("KLINIKMANAGEMENT", "TECHNIK");
  const year = new Date().getFullYear();
  const yearStart = new Date(`${year}-01-01T00:00:00Z`);
  const requests = await prisma.investmentRequest.findMany({
    where: { status: { not: "ENTWURF" } },
    select: {
      id: true, number: true, title: true, department: true, status: true, submittedAt: true, updatedAt: true,
      costInvestment: true, costExternalIt: true, costPlanning: true, costProcurement: true, costPositions: { select: { amount: true } },
      approvals: { where: { decision: "FREIGEGEBEN" }, select: { decidedAt: true } },
    },
  });

  const approvedStatuses: RequestStatus[] = ["FREIGEGEBEN", "AN_EINKAUF_UEBERMITTELT", "BESTELLT", "LIEFERUNG_AUSSTEHEND", "GELIEFERT", "ABGESCHLOSSEN"];
  const approvedThisYear = requests.filter((r) => r.approvals.some((a) => a.decidedAt >= yearStart));
  const approvedSum = approvedThisYear.reduce((s, r) => s + totalOf(r), 0);
  const pending = requests.filter((r) => r.status === "ZUR_FREIGABE");
  const inTechnik = requests.filter((r) => ["EINGEREICHT", "IN_BEARBEITUNG", "RUECKFRAGE_OFFEN", "ANGEBOTSEINHOLUNG", "UEBERARBEITUNG_ERFORDERLICH"].includes(r.status));
  const leadTimes = requests.filter((r) => r.submittedAt && r.approvals[0]).map((r) => (r.approvals[0].decidedAt.getTime() - r.submittedAt!.getTime()) / DAY);
  const avgLead = leadTimes.length ? Math.round(leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length) : null;

  const byStatus = (Object.keys(STATUS_LABELS) as RequestStatus[]).filter((s) => s !== "ENTWURF").map((s) => ({ label: STATUS_LABELS[s], value: requests.filter((r) => r.status === s).length, href: `/alle?status=${s}` })).filter((x) => x.value > 0);
  const deptMap = new Map<string, number>();
  for (const r of requests.filter((r) => approvedStatuses.includes(r.status))) deptMap.set(r.department, (deptMap.get(r.department) ?? 0) + totalOf(r));
  const byDept = [...deptMap.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  const oldestOpen = [...inTechnik, ...pending].filter((r) => r.submittedAt).sort((a, b) => a.submittedAt!.getTime() - b.submittedAt!.getTime()).slice(0, 6);

  const tiles = [
    { label: `Freigegeben ${year}`, value: formatEuro(approvedSum), sub: `${approvedThisYear.length} Anträge` },
    { label: "Warten auf Freigabe", value: String(pending.length), sub: formatEuro(pending.reduce((s, r) => s + totalOf(r), 0)) },
    { label: "In technischer Bearbeitung", value: String(inTechnik.length), sub: `${requests.filter((r) => r.status === "RUECKFRAGE_OFFEN").length} mit offener Rückfrage` },
    { label: "Ø Eingang bis Freigabe", value: avgLead === null ? "–" : `${avgLead} Tage`, sub: `aus ${leadTimes.length} Freigaben` },
  ];

  return (
    <>
      <PageHeader eyebrow="Klinikmanagement" title="Investitionsdashboard" description="Aktueller Stand aller Investitionen – automatisch aus dem Workflow, ohne separate Liste." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="card p-5">
            <div className="text-sm text-ink-500">{t.label}</div>
            <div className="mt-1 text-2xl font-bold text-ink-900 sm:text-3xl">{t.value}</div>
            <div className="mt-1 text-xs text-ink-500">{t.sub}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Anträge nach Status" description="Anzahl je internem Status" />
          <CardBody>{byStatus.length ? <Bars items={byStatus} format={(v) => String(v)} /> : <p className="text-sm text-ink-500">Keine Daten.</p>}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Freigegebenes Volumen nach Abteilung" description="Summe freigegebener Investitionen" />
          <CardBody>{byDept.length ? <Bars items={byDept} format={formatEuro} /> : <p className="text-sm text-ink-500">Noch keine Freigaben.</p>}</CardBody>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Längste Wartezeiten" description="Offene Anträge, sortiert nach Eingangsdatum" />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>Antragsnummer</th><th>Investitionsgegenstand</th><th>Abteilung</th><th>Eingereicht</th><th>Wartezeit</th><th>Status</th></tr></thead>
              <tbody>
                {oldestOpen.map((r) => (
                  <tr key={r.id}>
                    <td><Link href={`/antraege/${r.id}`} className="font-mono text-[13px] font-semibold text-brand-700 hover:underline">{r.number}</Link></td>
                    <td className="font-medium">{r.title}</td>
                    <td className="text-ink-600">{r.department}</td>
                    <td className="tabular-nums">{formatDate(r.submittedAt)}</td>
                    <td className="tabular-nums">{(() => { const d = Math.floor((Date.now() - r.submittedAt!.getTime()) / DAY); return d === 0 ? "seit heute" : d === 1 ? "1 Tag" : `${d} Tage`; })()}</td>
                    <td><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
