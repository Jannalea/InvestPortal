/**
 * Einladungs-E-Mail (reine Funktionen, auch im Browser nutzbar).
 * Sie wird per mailto im E-Mail-Programm (Outlook) geöffnet und dort selbst versendet.
 */
import { firstName, formatDate, ROLE_LABELS } from "@/lib/format";
import type { Role } from "@/generated/prisma/enums";

export interface InvitationMail {
  to: string;
  subject: string;
  body: string;
  link: string;
}

export function buildInvitationMail(input: { to: string; name: string; role: Role; link: string; expiresAt: Date; invitedBy: string }): InvitationMail {
  const until = formatDate(input.expiresAt);
  const subject = "Einladung zum InvestPortal – Asklepios Klinik Barmbek";
  const body = [
    `Hallo ${firstName(input.name)},`,
    "",
    "Sie wurden zum InvestPortal der Asklepios Klinik Barmbek eingeladen – dem digitalen Investitionsmanagement für konkrete Investitions- und Beschaffungsanforderungen.",
    "",
    `Ihre Rolle: ${ROLE_LABELS[input.role]}`,
    "",
    "Bitte melden Sie sich über den folgenden persönlichen Link an und vergeben Sie dabei Ihr eigenes Passwort:",
    "",
    input.link,
    "",
    `Der Link ist bis zum ${until} gültig und kann nur einmal verwendet werden. Bitte leiten Sie ihn nicht weiter.`,
    "",
    "Danach melden Sie sich jederzeit mit Ihrer dienstlichen E-Mail-Adresse und Ihrem Passwort an.",
    "",
    "Mit freundlichen Grüßen",
    input.invitedBy,
    "InvestPortal – Asklepios Klinik Barmbek",
  ].join("\r\n");
  return { to: input.to, subject, body, link: input.link };
}

export { toMailto } from "@/lib/mail/eml";

/** Vorschlag für den Anzeigenamen aus der E-Mail-Adresse (vorname.nachname@ → Vorname Nachname). */
export function nameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}
