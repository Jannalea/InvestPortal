/**
 * Anmeldeverfahren: lokale Konten mit E-Mail und selbst vergebenem Passwort (bcrypt).
 *
 * Jede Person mit berechtigter dienstlicher E-Mail-Domain registriert sich selbst
 * (Rolle Antragsteller). Erweiterte Rollen (Technik, Klinikmanagement, Einkauf,
 * Administrator) vergibt ein Administrator in der Benutzerverwaltung.
 * Eine Anbindung an Microsoft Entra ID ist ausdrücklich nicht vorgesehen.
 */

/** Erlaubte E-Mail-Domains (ALLOWED_EMAIL_DOMAINS, kommagetrennt). Ohne Angabe: asklepios.com. */
export function allowedEmailDomains(): string[] {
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
