/**
 * Zentrale Marken-Konfiguration.
 * Farben werden als CSS-Variablen in src/app/globals.css (@theme) gepflegt.
 * Sobald die freigegebene Logodatei vorliegt: Datei nach public/brand/ legen
 * und logoSrc setzen. Das offizielle Logo wird NICHT nachgebaut.
 */
export const brand = {
  appName: "InvestPortal",
  appTagline: "Digitales Investitionsmanagement",
  organisation: "Asklepios Klinik Barmbek",
  /** z. B. "/brand/asklepios-logo.svg" – bis dahin typografischer Platzhalter */
  logoSrc: null as string | null,
  logoAlt: "Asklepios Logo",
} as const;
