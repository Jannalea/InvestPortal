import "server-only";
import { prisma } from "@/lib/db";
import { hashInviteToken } from "./token";

/** Gültige, noch nicht verwendete Einladung zu einem Token finden (oder null). */
export async function findInvitation(token: string) {
  if (!token || token.length < 20) return null;
  const user = await prisma.user.findUnique({ where: { inviteTokenHash: hashInviteToken(token) } });
  if (!user || user.passwordHash || !user.active || !user.inviteExpiresAt || user.inviteExpiresAt < new Date()) return null;
  return user;
}
