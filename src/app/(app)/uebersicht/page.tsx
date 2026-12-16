import Link from "next/link";
import { CircleCheckBig, Filter, Hourglass, Timer, Wrench } from "lucide-react";
import { cn } from "@/lib/cn";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/Card";
import { CATEGORY_KEYS, CATEGORY_LABELS, formatDate, formatEuro } from "@/lib/format";
import { CategorySelect, parseCategory } from "@/components/request/CategoryFilter";
import { totalOf } from "@/lib/services/snapshot";
import { StatusBadge } from "@/components/ui/StatusBadge";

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
          <span className="h-2.5 rounded-full bg-ink-100"><span className="block h-2.5 rounded-full bg-brand-600" style={{ width: `${Math.max(2, (i.value / max) * 100)}%` }} /></span>
          <span className="text-right font-semibold text-ink-900 tabular-nums">{format(i.value)}</span>
        </li>
      ))}
    </ul>
  );
}

type Funding = "eigen" | "foerder";
const FUNDING_LABELS: Record<Funding, string> = { eigen: "Eigenmittel", foerder: "Fördermittel" };

function fundingText(r: { fundingOwn: boolean; fundingFlatRate: boolean; fundingIndividual: boolean }) {
  const parts = [r.fundingOwn && "Eigenmittel", r.fundingFlatRate && "Pauschale Fördermittel", r.fundingIndividual && "Einzelförderung"].filter(Boolean);
  return parts.length ? parts.join(", ") : "–";
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ finanzierung?: string; psp?: string; fachbereich?: string }> }) {
  await requireRole("KLINIKMANAGEMENT", "TECHNIK");
  const sp = await searchParams;
  const funding = sp.finanzierung === "eigen" || sp.finanzierung === "foerder" ? (sp.finanzierung as Funding) : undefined;
  const psp = sp.psp?.trim() || undefined;
  const category = parseCategory(sp.fachbereich);
  const filtered = Boolean(funding || psp || category);

  const year = new Date().getFullYear();
  const yearStart = new Date(`${year}-01-01T00:00:00Z`);
  const requests = await prisma.investmentRequest.findMany({
    where: { status: { not: "ENTWURF" } },
    select: {
      id: true, number: true, title: true, department: true, category: true, status: true, submittedAt: true, updatedAt: true,
      fundingOwn: true, fundingFlatRate: true, fundingIndividual: true, pspElement: true,
      costInvestment: true, costExternalIt: true, costPlanning: true, costProcurement: true, costPositions: { select: { amount: true } },
      approvals: { where: { decision: "FREIGEGEBEN" }, select: { decidedAt: true }, orderBy: { decidedAt: "desc" } },
    },
  });

  // Freigaben des laufenden Jahres – Grundlage für Kachel, Abteilungs-Diagramm und Tabelle
  const approvedAll = requests.filter((r) => r.approvals.some((a) => a.decidedAt >= yearStart));
  const pspOptions = [...new Set(approvedAll.map((r) => r.pspElement).filter((p): p is string => Boolean(p)))].sort((a, b) => a.localeCompare(b, "de"));
  const approvedThisYear = approvedAll
    .filter((r) => !funding || (funding === "eigen" ? r.fundingOwn : r.fundingFlatRate || r.fundingIndividual))
    .filter((r) => !psp || (psp === "__ohne" ? !r.pspElement : r.pspElement === psp))
    .filter((r) => !category || r.category === category)
    .sort((a, b) => b.approvals[0].decidedAt.getTime() - a.approvals[0].decidedAt.getTime());
  const approvedSum = approvedThisYear.reduce((s, r) => s + totalOf(r), 0);
  const pending = requests.filter((r) => r.status === "ZUR_FREIGABE");
  const onHold = requests.filter((r) => r.status === "ZURUECKGESTELLT").sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  const inTechnik = requests.filter((r) => ["EINGEREICHT", "IN_BEARBEITUNG", "RUECKFRAGE_OFFEN", "ANGEBOTSEINHOLUNG", "UEBERARBEITUNG_ERFORDERLICH"].includes(r.status));
  const leadTimes = requests.filter((r) => r.submittedAt && r.approvals[0]).map((r) => (r.approvals[0].decidedAt.getTime() - r.submittedAt!.getTime()) / DAY);
  const avgLead = leadTimes.length ? Math.round(leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length) : null;

  const deptMap = new Map<string, number>();
  for (const r of approvedThisYear) deptMap.set(r.department, (deptMap.get(r.department) ?? 0) + totalOf(r));
  const byDept = [...deptMap.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  const byCategory = CATEGORY_KEYS.map((k) => ({ label: CATEGORY_LABELS[k], value: approvedThisYear.filter((r) => r.category === k).reduce((s, r) => s + totalOf(r), 0) })).filter((x) => x.value > 0);

  const filterLabel = [funding && FUNDING_LABELS[funding], psp && (psp === "__ohne" ? "ohne PSP-Element" : `PSP ${psp}`), category && CATEGORY_LABELS[category]].filter(Boolean).join(" · ");
  const pendingSum = pending.reduce((s, r) => s + totalOf(r), 0);
  const openQuestions = requests.filter((r) => r.status === "RUECKFRAGE_OFFEN").length;
  const tiles = [
    { label: `Freigegeben ${year}`, value: formatEuro(approvedSum), sub: `${approvedThisYear.length} ${approvedThisYear.length === 1 ? "Antrag" : "Anträge"}${filtered ? ` · ${filterLabel}` : ""}`, icon: CircleCheckBig, featured: true, href: "#freigegeben" },
    { label: "Warten auf Freigabe", value: String(pending.length), sub: formatEuro(pendingSum), icon: Hourglass, attention: pending.length > 0, href: "/freigaben" },
    { label: "In technischer Bearbeitung", value: String(inTechnik.length), sub: `${openQuestions} mit offener Rückfrage${onHold.length ? ` · ${onHold.length} zurückgestellt` : ""}`, icon: Wrench, href: "#laufend" },
    { label: "Ø Eingang bis Freigabe", value: avgLead === null ? "–" : `${avgLead} ${avgLead === 1 ? "Tag" : "Tage"}`, sub: `aus ${leadTimes.length} Freigaben`, icon: Timer },
  ];

  return (
    <>
      <PageHeader eyebrow="Klinikmanagement" title="Investitionsdashboard" description="Aktueller Stand aller Investitionen – automatisch aus dem Workflow, ohne separate Liste." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => {
          const Icon = t.icon;
          const body = (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className={cn("text-sm font-medium", t.featured ? "text-white/85" : "text-ink-600")}>{t.label}</div>
                <span className={cn("rounded-lg p-2", t.featured ? "bg-white/15 text-white" : "bg-brand-50 text-brand-700")}><Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden /></span>
              </div>
              <div className={cn("mt-2 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl", t.featured ? "text-white" : "text-ink-900")}>{t.value}</div>
              <div className={cn("mt-1 flex items-center gap-2 text-xs", t.featured ? "text-white/80" : "text-ink-500")}>
                {t.attention && <span className="rounded-full bg-accent-600 px-2 py-0.5 font-semibold text-white">Handlungsbedarf</span>}
                <span>{t.sub}</span>
              </div>
            </>
          );
          const cls = cn("block rounded-2xl p-5 transition", t.featured ? "bg-brand-700 hover:bg-brand-800" : "card hover:border-brand-300");
          return t.href ? <Link key={t.label} href={t.href} className={cls}>{body}</Link> : <div key={t.label} className={cls}>{body}</div>;
        })}
      </div>

      <Card className="mb-6">
        <CardHeader icon={<Filter className="h-5 w-5" />} title={`Filter für „Freigegeben ${year}“`} description="Wirkt auf die Kachel „Freigegeben“, die Diagramme und die Liste der freigegebenen Investitionen." />
        <CardBody>
          <form action="/uebersicht" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
            <div>
              <label className="label" htmlFor="flt-fin">Finanzierung</label>
              <select id="flt-fin" name="finanzierung" defaultValue={funding ?? ""} className="input">
                <option value="">Alle Finanzierungsarten</option>
                <option value="eigen">Eigenmittel</option>
                <option value="foerder">Fördermittel (pauschal oder Einzelförderung)</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="flt-psp">PSP-Element</label>
              <select id="flt-psp" name="psp" defaultValue={psp ?? ""} className="input">
                <option value="">Alle PSP-Elemente</option>
                {pspOptions.map((p) => <option key={p} value={p}>{p}</option>)}
                <option value="__ohne">ohne PSP-Element</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="flt-cat">Fachbereich</label>
              <CategorySelect id="flt-cat" value={category} className="input" />
            </div>
            <div className="flex items-end gap-2">
              <button className="rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">Anwenden</button>
              {filtered && <Link href="/uebersicht" className="rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50">Zurücksetzen</Link>}
            </div>
          </form>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader title={`Freigegebenes Volumen ${year} nach Abteilung`} description={filtered ? filterLabel : "Summe der Freigaben im laufenden Jahr"} />
          <CardBody>{byDept.length ? <Bars items={byDept} format={formatEuro} /> : <p className="text-sm text-ink-500">Keine Freigaben für diese Auswahl.</p>}</CardBody>
        </Card>
        <Card>
          <CardHeader title={`Freigegebenes Volumen ${year} nach Fachbereich`} description={filtered ? filterLabel : "Medizintechnik, Betriebstechnik, IT"} />
          <CardBody>{byCategory.length ? <Bars items={byCategory} format={formatEuro} /> : <p className="text-sm text-ink-500">Keine Freigaben für diese Auswahl.</p>}</CardBody>
        </Card>
        <Card className="xl:col-span-2" id="laufend">
          <CardHeader title="Laufende Anträge in der Technik / Medizintechnik / IT" description="Antrag öffnen, um ihn bei Bedarf zurückzustellen – das ist keine Ablehnung." />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>Antragsnummer</th><th>Investitionsgegenstand</th><th>Fachbereich</th><th>Abteilung</th><th>Eingereicht</th><th className="text-right">Summe</th><th>Status</th></tr></thead>
              <tbody>
                {[...inTechnik, ...pending].map((r) => (
                  <tr key={r.id}>
                    <td><Link href={`/antraege/${r.id}`} className="font-mono text-[13px] font-semibold text-brand-700 hover:underline">{r.number}</Link></td>
                    <td className="font-medium">{r.title}</td>
                    <td className="text-ink-600">{CATEGORY_LABELS[r.category]}</td>
                    <td className="text-ink-600">{r.department}</td>
                    <td className="tabular-nums">{formatDate(r.submittedAt)}</td>
                    <td className="text-right tabular-nums">{totalOf(r) ? formatEuro(totalOf(r)) : "–"}</td>
                    <td><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
                {inTechnik.length + pending.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-ink-500">Keine laufenden Anträge.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
        {onHold.length > 0 && (
          <Card className="xl:col-span-2" id="zurueckgestellt">
            <CardHeader title={`Zurückgestellt (${onHold.length})`} description="Vorerst nicht weiterbearbeitet – jederzeit über den Antrag wieder aktivierbar." />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>Antragsnummer</th><th>Investitionsgegenstand</th><th>Fachbereich</th><th>Abteilung</th><th>Zurückgestellt am</th></tr></thead>
                <tbody>
                  {onHold.map((r) => (
                    <tr key={r.id}>
                      <td><Link href={`/antraege/${r.id}`} className="font-mono text-[13px] font-semibold text-brand-700 hover:underline">{r.number}</Link></td>
                      <td className="font-medium">{r.title}</td>
                      <td className="text-ink-600">{CATEGORY_LABELS[r.category]}</td>
                      <td className="text-ink-600">{r.department}</td>
                      <td className="tabular-nums">{formatDate(r.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
        <Card className="xl:col-span-2" id="freigegeben">
          <CardHeader title={`Freigegebene Investitionen ${year}`} description={`${approvedThisYear.length} ${approvedThisYear.length === 1 ? "Antrag" : "Anträge"} · ${formatEuro(approvedSum)}${filtered ? ` · ${filterLabel}` : ""}`} />
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>Antragsnummer</th><th>Investitionsgegenstand</th><th>Fachbereich</th><th>Abteilung</th><th>Finanzierung</th><th>PSP-Element</th><th>Freigabe</th><th className="text-right">Summe</th></tr></thead>
              <tbody>
                {approvedThisYear.map((r) => (
                  <tr key={r.id}>
                    <td><Link href={`/antraege/${r.id}`} className="font-mono text-[13px] font-semibold text-brand-700 hover:underline">{r.number}</Link></td>
                    <td className="font-medium">{r.title}</td>
                    <td className="text-ink-600">{CATEGORY_LABELS[r.category]}</td>
                    <td className="text-ink-600">{r.department}</td>
                    <td className="text-ink-600">{fundingText(r)}</td>
                    <td className="font-mono text-[13px] text-ink-700">{r.pspElement ?? "–"}</td>
                    <td className="tabular-nums">{formatDate(r.approvals[0].decidedAt)}</td>
                    <td className="text-right font-semibold tabular-nums">{formatEuro(totalOf(r))}</td>
                  </tr>
                ))}
                {approvedThisYear.length === 0 && <tr><td colSpan={8} className="py-6 text-center text-ink-500">Keine Freigaben für diese Auswahl.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
