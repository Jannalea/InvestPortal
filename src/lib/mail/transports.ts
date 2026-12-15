import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { outboxDir } from "@/lib/storage";

export interface OutgoingMail {
  from: string;
  to: string[];
  subject: string;
  text: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}

export interface MailTransport {
  id: string;
  send(mail: OutgoingMail): Promise<void>;
}

/** Legt E-Mails als .eml-Dateien ab (Standard im Prototyp, kein echter Versand). */
const fileTransport: MailTransport = {
  id: "file",
  async send(mail) {
    const t = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
    const info = await t.sendMail({ ...mail, to: mail.to.join(", ") });
    const dir = outboxDir();
    await mkdir(dir, { recursive: true });
    const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}.eml`;
    await writeFile(path.join(dir, name), info.message as Buffer);
  },
};

/**
 * Kein Versand, nur Protokoll (Tabelle EmailLog, Menü „E-Mail-Protokoll“).
 * Standard auf Vercel, da dort keine Dateien abgelegt werden können.
 */
const logTransport: MailTransport = {
  id: "log",
  async send() {
    // bewusst leer – Inhalt, Empfänger und Anhang stehen bereits im E-Mail-Protokoll
  },
};

const smtpTransport: MailTransport = {
  id: "smtp",
  async send(mail) {
    if (!process.env.SMTP_HOST) throw new Error("SMTP_HOST ist nicht konfiguriert.");
    const t = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    });
    await t.sendMail({ ...mail, to: mail.to.join(", ") });
  },
};

/**
 * Vorbereitet: Versand über Microsoft Graph (Outlook / Exchange Online).
 * Umsetzung: POST https://graph.microsoft.com/v1.0/users/{absender}/sendMail
 * mit App-Berechtigung Mail.Send (Client-Credentials-Flow).
 */
const graphTransport: MailTransport = {
  id: "graph",
  async send() {
    throw new Error("Der Outlook-/Microsoft-Graph-Versand ist noch nicht eingerichtet.");
  },
};

export function getTransport(): MailTransport {
  switch (process.env.MAIL_TRANSPORT ?? (process.env.VERCEL ? "log" : "file")) {
    case "log":
      return logTransport;
    case "smtp":
      return smtpTransport;
    case "graph":
      return graphTransport;
    default:
      return fileTransport;
  }
}
