import { Info } from "lucide-react";

/** Verbindlicher Hinweis zum Zweck des Portals – auf der Startseite und im Antragsformular. */
export function PortalNotice() {
  return (
    <div className="flex gap-3 rounded-2xl border border-warning-300 bg-warning-50 p-4 text-sm text-ink-800 sm:p-5" role="note">
      <Info className="mt-0.5 h-5 w-5 shrink-0 text-warning-700" aria-hidden />
      <div className="space-y-1.5">
        <p className="font-semibold text-ink-900">Wichtig</p>
        <p>
          Dieses Portal dient ausschließlich der Bearbeitung <strong>konkreter Investitions- und Beschaffungsanforderungen</strong>.
          {" "}Investitionswünsche für die <strong>jährliche Investitionsplanung</strong> dürfen hier nicht eingereicht werden. Diese werden weiterhin über die gesonderte Investitionsabfrage erfasst.
        </p>
        <p>Die Einreichung eines Antrags bedeutet <strong>keine Genehmigung</strong> der Investition.</p>
      </div>
    </div>
  );
}
