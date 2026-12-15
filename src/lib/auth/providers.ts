/**
 * Anmeldeverfahren.
 *
 * Prototyp: "local" – lokale Testkonten mit Passwort (bcrypt).
 * Später:   "entra" – Microsoft Entra ID (OpenID Connect).
 *
 * Integrationspfad Entra ID:
 *  1. App-Registrierung im Entra-Mandanten anlegen (Redirect-URI /api/auth/entra/callback).
 *  2. OIDC-Flow (z. B. mit "openid-client") in einer Route implementieren.
 *  3. Nach erfolgreicher Anmeldung Benutzer über `externalId` (oid-Claim) bzw. E-Mail
 *     finden oder anlegen (Rolle ANTRAGSTELLER), authProvider = "entra".
 *  4. createSession(user.id) aufrufen – der restliche Code bleibt unverändert,
 *     da alle Berechtigungen ausschließlich über getCurrentUser() laufen.
 *  5. Rollen können optional aus Entra-Gruppen abgeleitet werden (Mapping-Tabelle).
 */
export type AuthProviderId = "local" | "entra";

export function allowedEmailDomains(): string[] {
  return (process.env.ALLOWED_EMAIL_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

export function isEntraConfigured(): boolean {
  return Boolean(process.env.ENTRA_CLIENT_ID && process.env.ENTRA_TENANT_ID);
}
