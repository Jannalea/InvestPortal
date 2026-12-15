import { brand } from "@/config/brand";

/**
 * Asklepios-Logo (freigegebene Datei aus brand.logoSrc) mit Anwendungsname.
 * Ohne Logodatei (brand.logoSrc = null) erscheint ein neutraler typografischer Platzhalter – kein nachgebautes Logo.
 */
export function Logo({ compact = false }: { compact?: boolean }) {
  if (brand.logoSrc) {
    return (
      <div className="flex flex-col gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={brand.logoSrc} alt={brand.logoAlt} className={compact ? "h-6 w-auto self-start" : "h-8 w-auto self-start"} />
        {!compact && (
          <div className="leading-tight">
            <div className="text-base font-bold tracking-tight text-brand-700">{brand.appName}</div>
            <div className="text-[11px] font-medium text-ink-500">{brand.location}</div>
          </div>
        )}
      </div>
    );
  }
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
