/**
 * Einladungs-E-Mail (reine Funktionen, auch im Browser nutzbar).
 * Die E-Mail wird als .eml-Datei zum Download angeboten; Outlook öffnet sie
 * dank "X-Unsent: 1" als versandfertigen Entwurf.
 */
import { formatDate, ROLE_LABELS } from "@/lib/format";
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
    `Guten Tag ${input.name},`,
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

function utf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** RFC-5322-Nachricht als Entwurf (Outlook: X-Unsent). Betreff und Text UTF-8/Base64-kodiert. */
export function toEml(mail: InvitationMail): string {
  const encodedBody = utf8Base64(mail.body).replace(/.{1,76}/g, "$&\r\n");
  return [
    `To: ${mail.to}`,
    `Subject: =?UTF-8?B?${utf8Base64(mail.subject)}?=`,
    "X-Unsent: 1",
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    encodedBody,
  ].join("\r\n");
}

/** mailto-Link (öffnet das Standard-Mailprogramm, z. B. Outlook). */
export function toMailto(mail: InvitationMail): string {
  return `mailto:${encodeURIComponent(mail.to)}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`;
}

/** Vorschlag für den Anzeigenamen aus der E-Mail-Adresse (vorname.nachname@ → Vorname Nachname). */
export function nameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" ");
}
