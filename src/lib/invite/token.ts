import "server-only";
import { createHash, randomBytes } from "node:crypto";

/** Gültigkeit einer Einladung in Tagen. */
export const INVITE_VALID_DAYS = 14;

/** Erzeugt einen zufälligen Einladungs-Token. Gespeichert wird nur sein SHA-256-Hash. */
export function createInviteToken(now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashInviteToken(token), expiresAt: new Date(now.getTime() + INVITE_VALID_DAYS * 86_400_000) };
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
