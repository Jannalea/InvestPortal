import { Wrench } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { listRequests } from "@/lib/services/lists";
import { Card, EmptyState, PageHeader } from "@/components/ui/Card";
import { Tabs } from "@/components/ui/Tabs";
import { RequestTable } from "@/components/request/RequestTable";
import { OPEN_TECHNIK_STATUSES } from "@/lib/workflow/status";
import { CategorySelect, parseCategory } from "@/components/request/CategoryFilter";

export const metadata = { title: "Arbeitsbereich Technik / Medizintechnik / IT" };

export default async function TechnikPage({ searchParams }: { searchParams: Promise<{ ansicht?: string; q?: string; fachbereich?: string }> }) {
  const user = await requireRole("TECHNIK");
  const { ansicht = "neu", q, fachbereich } = await searchParams;
  const category = parseCategory(fachbereich);
  const cat: Prisma.InvestmentRequestWhereInput = category ? { category } : {};
  const notDraft: Prisma.InvestmentRequestWhereInput = { status: { not: "ENTWURF" } };

  const views: Record<string, { label: string; where: Prisma.InvestmentRequestWhereInput; description: string }> = {
    neu: { label: "Neue Anträge", where: { status: "EINGEREICHT" }, description: "Eingegangen und noch nicht übernommen." },
    meine: { label: "Meine Anträge", where: { assigneeId: user.id, status: { in: [...OPEN_TECHNIK_STATUSES, "ZUR_FREIGABE", "FREIGEGEBEN", "AN_EINKAUF_UEBERMITTELT", "BESTELLT", "LIEFERUNG_AUSSTEHEND", "GELIEFERT"] } }, description: "Ihnen zugewiesene, noch nicht abgeschlossene Anträge." },
    bearbeitung: { label: "In Bearbeitung", where: { status: { in: ["IN_BEARBEITUNG", "ANGEBOTSEINHOLUNG", "UEBERARBEITUNG_ERFORDERLICH"] } }, description: "Alle Anträge in technischer Bearbeitung." },
    rueckfragen: { label: "Offene Rückfragen", where: { status: "RUECKFRAGE_OFFEN" }, description: "Warten auf Antwort des Antragstellers." },
    freigabe: { label: "Zur Freigabe bereit", where: { status: "ZUR_FREIGABE" }, description: "Liegen dem Klinikmanagement zur Entscheidung vor." },
    zurueckgestellt: { label: "Zurückgestellt", where: { status: "ZURUECKGESTELLT" }, description: "Vom Klinikmanagement zurückgestellt – vorerst nicht weiterbearbeiten." },
    alle: { label: "Alle Anträge", where: notDraft, description: "Gesamtbestand aller eingereichten Anträge." },
  };
  const active = views[ansicht] ? ansicht : "neu";
  const search: Prisma.InvestmentRequestWhereInput = q
    ? { OR: [{ number: { contains: q, mode: "insensitive" } }, { title: { contains: q, mode: "insensitive" } }, { department: { contains: q, mode: "insensitive" } }] }
    : {};

  const [rows, ...counts] = await Promise.all([
    listRequests({ AND: [views[active].where, search, cat] }, active === "neu" ? { submittedAt: "asc" } : { updatedAt: "desc" }),
    ...Object.values(views).map((v) => prisma.investmentRequest.count({ where: { AND: [v.where, cat] } })),
  ]);
  const tabs = Object.entries(views).map(([key, v], i) => ({ key, label: v.label, count: counts[i] }));

  return (
    <>
      <PageHeader eyebrow="Arbeitsbereich" title="Technik / Medizintechnik / IT" description="Investitionsanforderungen aus Medizintechnik, Betriebstechnik und IT übernehmen, prüfen, Angebote einholen und zur Freigabe einreichen." />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { k: "neu", t: "Neue Anträge", c: counts[0], tone: "text-info-700" },
          { k: "meine", t: "Meine Anträge", c: counts[1], tone: "text-brand-700" },
          { k: "rueckfragen", t: "Offene Rückfragen", c: counts[3], tone: "text-warning-700" },
          { k: "freigabe", t: "Zur Freigabe", c: counts[4], tone: "text-success-700" },
        ].map((s) => (
          <a key={s.k} href={`/technik?ansicht=${s.k}${category ? `&fachbereich=${category}` : ""}`} className="card p-4 transition hover:shadow-raised">
            <div className="text-xs font-medium text-ink-500">{s.t}</div>
            <div className={`mt-1 text-3xl font-bold ${s.tone}`}>{s.c}</div>
          </a>
        ))}
      </div>
      <Tabs tabs={tabs} active={active} basePath="/technik" keep={{ fachbereich: category }} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-ink-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-sm text-ink-500">{views[active].description}</p>
          <form className="flex flex-col gap-2 sm:flex-row" action="/technik">
            <input type="hidden" name="ansicht" value={active} />
            <CategorySelect value={category} className="input sm:w-48" />
            <input name="q" defaultValue={q} placeholder="Suche: Nr., Gegenstand, Abteilung" className="input sm:w-72" aria-label="Suche" />
            <button className="rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800">Filtern</button>
          </form>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<Wrench className="h-7 w-7" />} title="Keine Anträge in dieser Ansicht" />
        ) : (
          <RequestTable rows={rows} columns={["number", "title", "category", "department", "assignee", "submittedAt", "status", "total"]} />
        )}
      </Card>
    </>
  );
}
