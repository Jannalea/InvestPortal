import { Info } from "lucide-react";

/** Verbindlicher Hinweis zum Zweck des Portals – auf der Startseite und im Antragsformular (kompakt, Hell-Magenta). */
export function PortalNotice({ className }: { className?: string }) {
  return (
    <div className={`flex gap-2 rounded-xl border border-accent-200 bg-accent-50 px-3 py-2 text-[11px] leading-snug text-ink-700 ${className ?? ""}`} role="note">
      <Info className="mt-px h-3.5 w-3.5 shrink-0 text-accent-600" aria-hidden />
      <div className="space-y-1">
        <p>
          Dieses Portal dient der Bearbeitung <strong>konkreter Investitionsanforderungen</strong>. Investitionswünsche im Rahmen der
          {" "}<strong>jährlichen Investitionsplanung</strong> dürfen hier nicht eingereicht werden. Diese werden weiterhin über die gesonderte Investitionsabfrage erfasst.
        </p>
        <p>Die Einreichung eines Antrags bedeutet <strong>keine Genehmigung</strong> der Investition.</p>
      </div>
    </div>
  );
}
