/**
 * Zentrale Marken-Konfiguration.
 * Farben werden als CSS-Variablen in src/app/globals.css (@theme) gepflegt.
 * Logo: freigegebene Original-Vektordateien aus dem Asklepios Design System (public/brand/).
 * Das Logo wird nicht verändert oder umgefärbt; auf Petrol-Flächen die Negativ-Variante verwenden.
 */
export const brand = {
  appName: "InvestPortal",
  appTagline: "Digitales Investitionsmanagement",
  organisation: "Asklepios Klinik Barmbek",
  /** Logo für helle Flächen (null = typografischer Platzhalter) */
  logoSrc: "/brand/asklepios-logo.svg" as string | null,
  /** Logo für Petrol-/dunkle Flächen */
  logoOnDarkSrc: "/brand/asklepios-logo-negativ.svg" as string | null,
  /** Standort-Zusatz unter dem Logo */
  location: "Klinik Barmbek",
  logoAlt: "Asklepios Logo",
} as const;
