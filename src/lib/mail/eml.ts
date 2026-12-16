/**
 * Erzeugt eine E-Mail als .eml-Datei (RFC 5322 / MIME), die Outlook dank
 * "X-Unsent: 1" als versandfertigen Entwurf öffnet – der Versand erfolgt
 * bewusst durch die Person selbst, nicht durch das Portal.
 * Reine Funktionen, auch im Browser nutzbar.
 */
export interface EmlAttachment {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface EmlInput {
  to: string;
  subject: string;
  body: string;
  attachments?: EmlAttachment[];
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

const utf8Base64 = (text: string) => bytesToBase64(new TextEncoder().encode(text));
const wrap76 = (b64: string) => b64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
/** Kodierter Header-Wert (RFC 2047) für Umlaute in Betreff und Dateinamen. */
const encodeWord = (text: string) => `=?UTF-8?B?${utf8Base64(text)}?=`;

export function toEml(mail: EmlInput, boundarySeed = "InvestPortal"): string {
  const body = mail.body.replace(/\r?\n/g, "\r\n");
  const headers = [`To: ${mail.to}`, `Subject: ${encodeWord(mail.subject)}`, "X-Unsent: 1", "MIME-Version: 1.0"];
  const textPart = ["Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrap76(utf8Base64(body))];
  if (!mail.attachments?.length) return [...headers, ...textPart, ""].join("\r\n");

  const boundary = `----=_${boundarySeed}_${mail.attachments.length}_${mail.subject.length}`;
  const lines = [...headers, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", `--${boundary}`, ...textPart];
  for (const a of mail.attachments) {
    const name = encodeWord(a.fileName);
    lines.push(
      `--${boundary}`,
      `Content-Type: ${a.mimeType}; name="${name}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${name}"`,
      "",
      wrap76(bytesToBase64(a.bytes)),
    );
  }
  lines.push(`--${boundary}--`, "");
  return lines.join("\r\n");
}

/** mailto-Link (öffnet das Standard-Mailprogramm, z. B. Outlook) – ohne Anhang. */
export function toMailto(mail: { to: string; subject: string; body: string }): string {
  return `mailto:${encodeURIComponent(mail.to)}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`;
}
