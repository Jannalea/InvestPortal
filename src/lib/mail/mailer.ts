import "server-only";
import { prisma } from "@/lib/db";
import { readStoredFile } from "@/lib/storage";
import { getTransport } from "./transports";
import { parseAddressList, routeRecipients, type MailMode } from "./routing";

export interface SendEmailInput {
  kind: string;
  requestId?: string | null;
  to: string[];
  subject: string;
  body: string;
  /** Gleicher Schlüssel = gleiche fachliche Nachricht. Bereits gesendete Nachrichten werden nicht erneut versendet. */
  idempotencyKey: string;
  attachmentDocumentId?: string | null;
  createdById: string;
  isDuplicateCopy?: boolean;
}

export function mailMode(): MailMode {
  return process.env.MAIL_MODE === "live" ? "live" : "test";
}

/**
 * Zentraler E-Mail-Service:
 *  - protokolliert jeden Versuch in EmailLog
 *  - leitet im Testmodus ausschließlich an Testempfänger
 *  - verhindert Doppelversand über einen eindeutigen Idempotenzschlüssel
 *  - Fehlschläge bleiben mit Fehlermeldung sichtbar und können wiederholt werden
 */
export async function sendEmail(input: SendEmailInput) {
  const mode = mailMode();
  const transport = getTransport();

  const existing = await prisma.emailLog.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing?.status === "GESENDET") return { log: existing, alreadySent: true };

  let actual: string[];
  let routingError: string | null = null;
  try {
    actual = routeRecipients(input.to, mode, parseAddressList(process.env.MAIL_TEST_RECIPIENTS || process.env.ADMIN_EMAIL)).actual;
  } catch (e) {
    actual = [];
    routingError = (e as Error).message;
  }

  const subject = mode === "test" ? `[TEST] ${input.subject}` : input.subject;
  const body =
    mode === "test"
      ? `*** TESTMODUS – Diese E-Mail wurde an Testempfänger umgeleitet. Ursprüngliche Empfänger: ${input.to.join(", ")} ***\n\n${input.body}`
      : input.body;

  const log = existing
    ? await prisma.emailLog.update({ where: { id: existing.id }, data: { status: "AUSSTEHEND", actualTo: actual.join(", "), subject, body, transport: transport.id, testMode: mode === "test" } })
    : await prisma.emailLog.create({
        data: {
          kind: input.kind,
          requestId: input.requestId ?? null,
          intendedTo: input.to.join(", "),
          actualTo: actual.join(", "),
          subject,
          body,
          transport: transport.id,
          testMode: mode === "test",
          idempotencyKey: input.idempotencyKey,
          isDuplicateCopy: input.isDuplicateCopy ?? false,
          attachmentDocumentId: input.attachmentDocumentId ?? null,
          createdById: input.createdById,
        },
      });

  try {
    if (routingError) throw new Error(routingError);
    const attachments = [];
    if (input.attachmentDocumentId) {
      const doc = await prisma.document.findUniqueOrThrow({ where: { id: input.attachmentDocumentId } });
      attachments.push({ filename: doc.fileName, content: await readStoredFile(doc.storageKey), contentType: doc.mimeType });
    }
    await transport.send({ from: process.env.MAIL_FROM ?? "InvestPortal <noreply@localhost>", to: actual, subject, text: body, attachments });
    const sent = await prisma.emailLog.update({ where: { id: log.id }, data: { status: "GESENDET", sentAt: new Date(), error: null, attempts: { increment: 1 } } });
    return { log: sent, alreadySent: false };
  } catch (e) {
    const failed = await prisma.emailLog.update({ where: { id: log.id }, data: { status: "FEHLGESCHLAGEN", error: (e as Error).message.slice(0, 1000), attempts: { increment: 1 } } });
    return { log: failed, alreadySent: false };
  }
}
