import { describe, expect, it } from "vitest";
import { buildInvitationMail, nameFromEmail, toMailto } from "@/lib/invite/mail";
import { toEml } from "@/lib/mail/eml";
import { createInviteToken, hashInviteToken } from "@/lib/invite/token";

describe("Einladungen", () => {
  const mail = buildInvitationMail({ to: "direktion@asklepios.com", name: "Direktion", role: "KLINIKMANAGEMENT", link: "https://example.test/einladung/abc", expiresAt: new Date("2026-12-30T12:00:00Z"), invitedBy: "Janna Böhe" });

  it("E-Mail enthält Link, Rolle und Gültigkeit", () => {
    expect(mail.body).toContain("https://example.test/einladung/abc");
    expect(mail.body).toContain("Klinikmanagement");
    expect(mail.body).toContain("30.12.2026");
  });

  it("Einladung wird per mailto im E-Mail-Programm geöffnet", () => {
    expect(toMailto(mail)).toContain(encodeURIComponent("https://example.test/einladung/abc"));
  });

  it(".eml öffnet in Outlook als Entwurf und ist UTF-8-sicher", () => {
    const eml = toEml(mail);
    expect(eml).toMatch(/^To: direktion@asklepios\.com\r\n/);
    expect(eml).toContain("X-Unsent: 1");
    const body = eml.split("\r\n\r\n")[1].replace(/\r\n/g, "");
    expect(Buffer.from(body, "base64").toString("utf8")).toBe(mail.body);
    expect(toMailto(mail)).toMatch(/^mailto:direktion%40asklepios\.com\?subject=/);
  });

  it("Name wird aus der E-Mail-Adresse vorgeschlagen", () => {
    expect(nameFromEmail("anna-lena.mueller@asklepios.com")).toBe("Anna Lena Mueller");
  });

  it("Token ist zufällig, gespeichert wird nur der Hash", () => {
    const a = createInviteToken(new Date("2026-12-16T00:00:00Z"));
    const b = createInviteToken();
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toBe(hashInviteToken(a.token));
    expect(a.hash).not.toContain(a.token);
    expect(a.expiresAt.toISOString()).toBe("2026-12-30T00:00:00.000Z");
  });
});

describe("E-Mail an den Einkauf (.eml mit Anhang)", () => {
  it("enthält Empfänger, Betreff und PDF-Anhang", () => {
    const pdf = new TextEncoder().encode("%PDF-1.7 Testinhalt äöü");
    const eml = toEml({ to: "Investitionen.AEV@Asklepios.com", subject: "Investitionsantrag INV-2026-0005 – EKG-Gerät", body: "Hallo Zusammen,\n\nbitte beauftragen Sie den angehängten Investitionsantrag.", attachments: [{ fileName: "INV-2026-0005.pdf", mimeType: "application/pdf", bytes: pdf }] });
    expect(eml).toContain("To: Investitionen.AEV@Asklepios.com");
    expect(eml).toContain("X-Unsent: 1");
    expect(eml).toMatch(/Content-Type: multipart\/mixed; boundary="([^"]+)"/);
    expect(eml).toContain("Content-Disposition: attachment");
    const boundary = eml.match(/boundary="([^"]+)"/)![1];
    const parts = eml.split(`--${boundary}`);
    expect(parts).toHaveLength(4); // Vorspann, Text, Anhang, Abschluss
    const att = parts[2].split("\r\n\r\n")[1].replace(/\r\n/g, "");
    expect(Buffer.from(att, "base64").toString("utf8")).toBe("%PDF-1.7 Testinhalt äöü");
    const text = parts[1].split("\r\n\r\n")[1].replace(/\r\n/g, "");
    expect(Buffer.from(text, "base64").toString("utf8")).toBe("Hallo Zusammen,\r\n\r\nbitte beauftragen Sie den angehängten Investitionsantrag.");
  });
});
