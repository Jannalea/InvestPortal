import "server-only";
import { prisma } from "@/lib/db";
import type { RequestStatus } from "@/generated/prisma/enums";
import { ServiceError } from "./errors";

/** Status, in denen ein Antrag noch eine verantwortliche Person braucht. */
const OPEN_ASSIGNMENT_STATUSES: RequestStatus[] = ["EINGEREICHT", "IN_BEARBEITUNG", "RUECKFRAGE_OFFEN", "ANGEBOTSEINHOLUNG", "UEBERARBEITUNG_ERFORDERLICH", "ZUR_FREIGABE", "FREIGEGEBEN", "ZURUECKGESTELLT"];

/**
 * Benutzer löschen (nur Administratoren).
 * - Ohne Bezug zu Anträgen (keine Anträge, Nachrichten, Verlaufseinträge …) wird das Konto vollständig entfernt.
 * - Sonst wird es gesperrt und anonymisiert (E-Mail, Telefon, Passwort, Einladung). Der Name bleibt erhalten,
 *   damit Verlauf und Freigabevermerke nachvollziehbar bleiben.
 */
export async function deleteUser(adminId: string, userId: string): Promise<{ mode: "entfernt" | "anonymisiert"; name: string }> {
  if (adminId === userId) throw new ServiceError("Du kannst dein eigenes Konto nicht löschen.");
  return prisma.$transaction(async (tx) => {
    const u = await tx.user.findUnique({
      where: { id: userId },
      include: { _count: { select: { requests: true, assigned: true, comments: true, statusChanges: true, approvals: true, documents: true, auditEntries: true, offers: true, emails: true } } },
    });
    if (!u || u.deletedAt) throw new ServiceError("Benutzer nicht gefunden.");
    const open = await tx.investmentRequest.findMany({ where: { assigneeId: userId, status: { in: OPEN_ASSIGNMENT_STATUSES } }, select: { number: true } });
    if (open.length) throw new ServiceError(`${u.name} ist noch für ${open.length === 1 ? "den Antrag" : "die Anträge"} ${open.map((r) => r.number).join(", ")} verantwortlich. Bitte zuerst einer anderen Person zuweisen.`);

    const references = Object.values(u._count).reduce((a, b) => a + b, 0);
    if (references === 0) {
      await tx.user.delete({ where: { id: userId } });
      await tx.auditLog.create({ data: { userId: adminId, action: "BENUTZER_GELOESCHT", details: { userId, name: u.name, mode: "entfernt" } } });
      return { mode: "entfernt" as const, name: u.name };
    }
    await tx.user.update({
      where: { id: userId },
      data: {
        email: `geloescht-${userId}@geloescht.invalid`,
        passwordHash: null, phone: null, isAdmin: false, active: false, externalId: null,
        inviteTokenHash: null, inviteExpiresAt: null,
        deletedAt: new Date(),
      },
    });
    await tx.notification.deleteMany({ where: { userId } });
    await tx.auditLog.create({ data: { userId: adminId, action: "BENUTZER_GELOESCHT", details: { userId, name: u.name, mode: "anonymisiert" } } });
    return { mode: "anonymisiert" as const, name: u.name };
  });
}
