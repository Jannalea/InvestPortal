import { brand } from "@/config/brand";

/**
 * Platz für das offizielle Asklepios-Logo.
 * Solange keine freigegebene Logodatei vorliegt (brand.logoSrc = null),
 * wird ein neutraler typografischer Platzhalter angezeigt – kein nachgebautes Logo.
 */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      {brand.logoSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={brand.logoSrc} alt={brand.logoAlt} className="h-9 w-auto" />
      ) : (
        <div className="flex h-10 items-center rounded-lg border border-dashed border-ink-300 px-2.5 text-[10px] font-semibold tracking-[0.18em] text-ink-400 uppercase" title="Platzhalter für das freigegebene Logo">
          Logo
        </div>
      )}
      {!compact && (
        <div className="leading-tight">
          <div className="text-base font-bold tracking-tight text-brand-800">{brand.appName}</div>
          <div className="text-[11px] font-medium text-ink-500">{brand.organisation}</div>
        </div>
      )}
    </div>
  );
}
