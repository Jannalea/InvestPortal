import { Info } from "lucide-react";

/** Verbindlicher Hinweis zum Zweck des Portals – auf der Startseite und im Antragsformular. */
export function PortalNotice({ className }: { className?: string }) {
  return (
    <div className={`flex gap-2.5 rounded-2xl border border-accent-200 bg-accent-50 px-4 py-3 text-xs leading-relaxed text-ink-700 ${className ?? ""}`} role="note">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" aria-hidden />
      <div className="space-y-1">
        <p className="font-semibold text-accent-700">Wichtig</p>
        <p>
          Dieses Portal dient ausschließlich der Bearbeitung <strong>konkreter Investitions- und Beschaffungsanforderungen</strong>.
          {" "}Investitionswünsche für die <strong>jährliche Investitionsplanung</strong> dürfen hier nicht eingereicht werden. Diese werden weiterhin über die gesonderte Investitionsabfrage erfasst.
        </p>
        <p>Die Einreichung eines Antrags bedeutet <strong>keine Genehmigung</strong> der Investition.</p>
      </div>
    </div>
  );
}
