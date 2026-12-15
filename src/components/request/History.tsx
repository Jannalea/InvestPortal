import { History as HistoryIcon } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTime, ROLE_LABELS } from "@/lib/format";
import { toApplicantView } from "@/lib/workflow/status";
import { AUDIT_LABELS, FIELD_LABELS, formatAuditValue } from "@/lib/field-labels";
import type { FullRequest } from "@/lib/services/queries";

/** Vollständiger Bearbeitungsverlauf für Fachpersonal: Statuswechsel + Änderungsprotokoll. */
export function StaffHistory({ request }: { request: FullRequest }) {
  type Entry = { at: Date; key: string; node: React.ReactNode };
  const entries: Entry[] = [];
  for (const s of request.statusChanges) {
    entries.push({
      at: s.createdAt,
      key: `s-${s.id}`,
      node: (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {s.fromStatus && <><StatusBadge status={s.fromStatus} /><span className="text-ink-400">→</span></>}
            <StatusBadge status={s.toStatus} />
          </div>
          {s.comment && <p className="mt-1.5 text-sm whitespace-pre-line text-ink-700">{s.comment}</p>}
          <p className="mt-1 text-xs text-ink-500">{s.user.name} ({ROLE_LABELS[s.user.role]}) · {formatDateTime(s.createdAt)}</p>
        </>
      ),
    });
  }
  for (const a of request.auditEntries) {
    if (["ZUR_FREIGABE_EINGEREICHT", "FREIGEGEBEN", "ABGELEHNT", "ZUR_UEBERARBEITUNG_ZURUECKGEGEBEN", "ANTRAG_ANGELEGT", "AN_EINKAUF_UEBERMITTELT", "BESTELLUNG_BESTAETIGT", "LIEFERUNG_BESTAETIGT", "LIEFERTERMIN_GESETZT"].includes(a.action)) continue; // bereits als Statuswechsel sichtbar
    const details = a.details as Record<string, unknown> | null;
    const changes = (details?.changes as { field: string; from: unknown; to: unknown }[] | undefined) ?? [];
    entries.push({
      at: a.createdAt,
      key: `a-${a.id}`,
      node: (
        <>
          <div className="text-sm font-medium text-ink-800">{AUDIT_LABELS[a.action] ?? a.action}</div>
          {changes.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-xs text-ink-600">
              {changes.map((c, i) => (
                <li key={i}><span className="font-medium">{FIELD_LABELS[c.field] ?? c.field}:</span> {formatAuditValue(c.from)} → {formatAuditValue(c.to)}</li>
              ))}
            </ul>
          )}
          {details && !changes.length && details.supplier !== undefined && <p className="mt-0.5 text-xs text-ink-600">{String(details.supplier)}</p>}
          {details && Array.isArray(details.files) && <p className="mt-0.5 text-xs text-ink-600">{(details.files as string[]).join(", ")}</p>}
          {details?.error !== undefined && <p className="mt-0.5 text-xs text-danger-700">{String(details.error)}</p>}
          <p className="mt-1 text-xs text-ink-500">{a.user.name} · {formatDateTime(a.createdAt)}</p>
        </>
      ),
    });
  }
  entries.sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <Card id="verlauf">
      <CardHeader icon={<HistoryIcon className="h-5 w-5" />} title="Bearbeitungsverlauf" description="Automatisch dokumentiert – jede Statusänderung und jede Datenänderung mit Person und Zeitpunkt." />
      <CardBody>
        <ol className="relative space-y-5 border-l border-ink-200 pl-6">
          {entries.map((e) => (
            <li key={e.key} className="relative">
              <span className="absolute top-1.5 -left-[29px] h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-500 ring-1 ring-brand-200" />
              {e.node}
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}

/** Vereinfachter Verlauf für Antragsteller – ohne interne Details. */
export function ApplicantHistory({ request }: { request: FullRequest }) {
  const items: { label: string; at: Date; note?: string }[] = [];
  for (const s of request.statusChanges) {
    const v = toApplicantView(s.toStatus);
    const label = s.toStatus === "ENTWURF" ? "Entwurf angelegt" : s.toStatus === "AN_EINKAUF_UEBERMITTELT" ? "An den Einkauf übermittelt" : s.toStatus === "LIEFERUNG_AUSSTEHEND" ? "Liefertermin festgelegt" : v.label;
    const note = s.toStatus === "ABGELEHNT" ? s.comment ?? undefined : undefined;
    if (items.at(-1)?.label === label) continue;
    items.push({ label, at: s.createdAt, note });
  }
  items.reverse();
  return (
    <Card id="verlauf">
      <CardHeader icon={<HistoryIcon className="h-5 w-5" />} title="Bearbeitungsverlauf" />
      <CardBody>
        <ol className="relative space-y-4 border-l border-ink-200 pl-6">
          {items.map((i, idx) => (
            <li key={idx} className="relative">
              <span className="absolute top-1.5 -left-[29px] h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-500 ring-1 ring-brand-200" />
              <div className="text-sm font-medium text-ink-900">{i.label}</div>
              {i.note && <p className="mt-0.5 text-sm text-ink-600">{i.note}</p>}
              <div className="text-xs text-ink-500">{formatDateTime(i.at)}</div>
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}
