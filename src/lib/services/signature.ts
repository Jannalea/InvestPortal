import "server-only";
import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/roles";
import { deleteStoredFile, readStoredFile, storeFile } from "@/lib/storage";
import { sha256 } from "@/lib/hash";
import { ServiceError } from "./errors";

/**
 * Hinterlegte Unterschrift (Bild) der Klinikleitung.
 * Wird ausschließlich bei der eigenen Freigabe in das AGH-Formular (Feld d) „Unterschrift“) eingefügt.
 * Hinweis: Ein eingefügtes Unterschriftsbild ist KEINE elektronische Signatur im Sinne von eIDAS;
 * Nachweis der Freigabe bleiben Benutzerkennung, Zeitpunkt und Prüfsumme (Approval/AuditLog).
 */
export const SIGNATURE_MIME: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg" };
export const SIGNATURE_MAX_BYTES = 1024 * 1024;

export function canHaveSignature(user: Pick<SessionUser, "role" | "isAdmin">): boolean {
  return hasRole(user, "KLINIKMANAGEMENT");
}

export async function saveSignature(user: SessionUser, file: File) {
  if (!canHaveSignature(user)) throw new ServiceError("Nur die Klinikleitung kann eine Unterschrift hinterlegen.");
  const ext = SIGNATURE_MIME[file.type];
  if (!ext) throw new ServiceError("Bitte laden Sie die Unterschrift als PNG- oder JPG-Bild hoch.");
  if (file.size === 0) throw new ServiceError("Die Datei ist leer.");
  if (file.size > SIGNATURE_MAX_BYTES) throw new ServiceError("Das Bild ist größer als 1 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const stored = await storeFile(bytes, { area: "signaturen", extension: ext });
  const before = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { signatureKey: true } });
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { signatureKey: stored.storageKey, signatureMimeType: file.type, signatureUpdatedAt: new Date() } }),
    prisma.auditLog.create({ data: { userId: user.id, action: before.signatureKey ? "UNTERSCHRIFT_ERSETZT" : "UNTERSCHRIFT_HINTERLEGT", details: { sha256: stored.sha256 } } }),
  ]);
  if (before.signatureKey) await deleteStoredFile(before.signatureKey).catch(() => undefined);
}

export async function removeSignature(user: SessionUser) {
  const before = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { signatureKey: true } });
  if (!before.signatureKey) return;
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { signatureKey: null, signatureMimeType: null, signatureUpdatedAt: null } }),
    prisma.auditLog.create({ data: { userId: user.id, action: "UNTERSCHRIFT_ENTFERNT" } }),
  ]);
  await deleteStoredFile(before.signatureKey).catch(() => undefined);
}

/** Eigene Unterschrift laden (oder null). */
export async function loadSignature(userId: string): Promise<{ bytes: Uint8Array; mimeType: string; sha256: string; updatedAt: Date | null } | null> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { signatureKey: true, signatureMimeType: true, signatureUpdatedAt: true } });
  if (!u?.signatureKey || !u.signatureMimeType) return null;
  const bytes = new Uint8Array(await readStoredFile(u.signatureKey));
  return { bytes, mimeType: u.signatureMimeType, sha256: sha256(bytes), updatedAt: u.signatureUpdatedAt };
}
