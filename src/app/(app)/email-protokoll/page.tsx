import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Alert, Card, EmptyState, PageHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/StatusBadge";
import { formatDateTime } from "@/lib/format";
import { mailMode } from "@/lib/mail/mailer";
import { getTransport } from "@/lib/mail/transports";
import { hasRole } from "@/lib/roles";

export const metadata = { title: "E-Mail-Protokoll" };

export default async function EmailLogPage() {
  const user = await requireUser();
  if (!hasRole(user, "TECHNIK", "KLINIKMANAGEMENT")) redirect("/");
  const logs = await prisma.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { request: { select: { id: true, number: true } }, createdBy: { select: { name: true } } } });
  return (
    <>
      <PageHeader title="E-Mail-Protokoll" description="Nachvollziehbare Protokollierung aller Versandversuche über den zentralen E-Mail-Service." />
      {mailMode() === "test" && <div className="mb-6"><Alert tone="warning" title="Testmodus aktiv">E-Mails werden ausschließlich an die konfigurierten Testempfänger zugestellt (MAIL_TEST_RECIPIENTS). Transport: {getTransport().id}{getTransport().id === "log" ? " (kein Versand, nur Protokoll)" : ""}.</Alert></div>}
      <Card>
        {logs.length === 0 ? <EmptyState title="Noch keine E-Mails versendet" /> : (
          <div className="overflow-x-auto">
            <table className="table-base min-w-[900px]">
              <thead><tr><th>Zeitpunkt</th><th>Antrag</th><th>Art</th><th>Betreff</th><th>Beabsichtigt an</th><th>Tatsächlich an</th><th>Status</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="text-xs tabular-nums">{formatDateTime(l.sentAt ?? l.updatedAt)}<div className="text-ink-400">{l.createdBy.name} · {l.attempts} Versuch(e)</div></td>
                    <td>{l.request ? <Link href={`/antraege/${l.request.id}`} className="font-mono text-xs font-semibold text-brand-700 hover:underline">{l.request.number}</Link> : "–"}</td>
                    <td className="text-xs">{l.isDuplicateCopy ? "Kopie" : l.kind}</td>
                    <td className="max-w-xs truncate text-xs">{l.subject}</td>
                    <td className="text-xs">{l.intendedTo}</td>
                    <td className="text-xs">{l.actualTo || "–"}{l.testMode && <div className="text-warning-700">Testmodus</div>}</td>
                    <td><Badge tone={l.status === "GESENDET" ? "success" : l.status === "FEHLGESCHLAGEN" ? "danger" : "warning"}>{l.status === "GESENDET" ? "gesendet" : l.status === "FEHLGESCHLAGEN" ? "fehlgeschlagen" : "ausstehend"}</Badge>{l.error && <div className="mt-1 max-w-[14rem] text-xs text-danger-700">{l.error}</div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
