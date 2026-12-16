/**
 * Anmeldeverfahren: lokale Konten mit E-Mail und selbst vergebenem Passwort (bcrypt).
 *
 * Jede Person mit berechtigter dienstlicher E-Mail-Domain registriert sich selbst
 * (Rolle Antragsteller). Erweiterte Rollen (Technik, Klinikmanagement, Einkauf,
 * Administrator) vergibt ein Administrator in der Benutzerverwaltung.
 * Eine Anbindung an Microsoft Entra ID ist ausdrücklich nicht vorgesehen.
 */

/**
 * Erlaubte E-Mail-Domains. Im Online-Betrieb (Vercel) ausschließlich asklepios.com –
 * unabhängig von ALLOWED_EMAIL_DOMAINS. Lokal (Entwicklung/Tests) per ALLOWED_EMAIL_DOMAINS
 * erweiterbar, z. B. um die Testdomain asklepios.test; ohne Angabe ebenfalls asklepios.com.
 */
export const PRODUCTION_EMAIL_DOMAIN = "asklepios.com";

export function allowedEmailDomains(): string[] {
  if (process.env.VERCEL) return [PRODUCTION_EMAIL_DOMAIN];
  return (process.env.ALLOWED_EMAIL_DOMAINS || "asklepios.com")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Selbstregistrierung erlaubt? Standard: ja (auch auf Vercel).
 * Nur mit REGISTRATION_ENABLED="false" abschaltbar – dann legt der Administrator Konten an.
 */
export function registrationEnabled(): boolean {
  return process.env.REGISTRATION_ENABLED !== "false";
}
