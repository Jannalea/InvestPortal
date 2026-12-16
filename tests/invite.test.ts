import { describe, expect, it } from "vitest";
import { buildInvitationMail, nameFromEmail, toEml, toMailto } from "@/lib/invite/mail";
import { createInviteToken, hashInviteToken } from "@/lib/invite/token";

describe("Einladungen", () => {
  const mail = buildInvitationMail({ to: "direktion@asklepios.com", name: "Direktion", role: "KLINIKMANAGEMENT", link: "https://example.test/einladung/abc", expiresAt: new Date("2026-12-30T12:00:00Z"), invitedBy: "Janna Böhe" });

  it("E-Mail enthält Link, Rolle und Gültigkeit", () => {
    expect(mail.body).toContain("https://example.test/einladung/abc");
    expect(mail.body).toContain("Klinikmanagement");
    expect(mail.body).toContain("30.12.2026");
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
