"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin, createSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { hashPassword, passwordPolicyIssue } from "@/lib/auth/password";
import { allowedEmailDomains } from "@/lib/auth/providers";
import { homePathFor } from "@/lib/auth/home";
import { isAllowedEmail } from "@/lib/rules";
import { departmentFromForm, INVALID_DEPARTMENT } from "@/lib/services/departments";
import { createInviteToken } from "@/lib/invite/token";
import { findInvitation } from "@/lib/invite/lookup";
import { buildInvitationMail, nameFromEmail, type InvitationMail } from "@/lib/invite/mail";
import type { ActionResult } from "@/lib/action-result";
import type { Role } from "@/generated/prisma/enums";

const ROLES: Role[] = ["ANTRAGSTELLER", "TECHNIK", "KLINIKMANAGEMENT", "EINKAUF"];

export type InviteResult = { ok: true; message: string; mail: InvitationMail } | { ok: false; error: string } | null;

/** Basis-URL der Anwendung – aus der aktuellen Anfrage (funktioniert auf Vercel und lokal). */
async function baseUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  return process.env.APP_BASE_URL ?? "http://localhost:3000";
}

async function issueInvitation(userId: string, adminId: string, adminName: string): Promise<InvitationMail> {
  const { token, hash, expiresAt } = createInviteToken();
  const u = await prisma.user.update({ where: { id: userId }, data: { inviteTokenHash: hash, inviteExpiresAt: expiresAt, invitedAt: new Date(), invitedById: adminId } });
  await prisma.auditLog.create({ data: { userId: adminId, action: "BENUTZER_EINGELADEN", details: { userId, email: u.email, role: u.role } } });
  return buildInvitationMail({ to: u.email, name: u.name, role: u.role, link: `${await baseUrl()}/einladung/${token}`, expiresAt, invitedBy: adminName });
}

/** Administrator lädt eine Kollegin / einen Kollegen mit E-Mail-Adresse und Rolle ein. */
export async function inviteUserAction(_p: InviteResult, fd: FormData): Promise<InviteResult> {
  const admin = await requireAdmin();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const role = String(fd.get("role")) as Role;
  const name = String(fd.get("name") ?? "").trim() || nameFromEmail(email);
  const department = departmentFromForm(fd.get("department"));
  const jobTitle = String(fd.get("jobTitle") ?? "").trim() || null;
  if (!isAllowedEmail(email, allowedEmailDomains())) return { ok: false, error: `Einladungen nur an dienstliche Adressen (${allowedEmailDomains().map((d) => "@" + d).join(", ")}).` };
  if (!ROLES.includes(role)) return { ok: false, error: "Bitte wählen Sie eine Rolle." };
  if (department === false) return { ok: false, error: INVALID_DEPARTMENT };

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing?.passwordHash) return { ok: false, error: "Für diese E-Mail-Adresse existiert bereits ein aktives Konto. Rolle bitte in der Liste ändern." };
  const user = existing
    ? await prisma.user.update({ where: { id: existing.id }, data: { name, role, department: department ?? existing.department, jobTitle: jobTitle ?? existing.jobTitle, active: true } })
    : await prisma.user.create({ data: { email, name, role, department, jobTitle, passwordHash: null } });
  const mail = await issueInvitation(user.id, admin.id, admin.name);
  revalidatePath("/admin/benutzer");
  return { ok: true, message: `Einladung für ${email} erstellt.`, mail };
}

/** Neue Einladung für ein noch nicht aktiviertes Konto (alter Link wird ungültig). */
export async function reinviteUserAction(_p: InviteResult, fd: FormData): Promise<InviteResult> {
  const admin = await requireAdmin();
  const user = await prisma.user.findUnique({ where: { id: String(fd.get("userId")) } });
  if (!user) return { ok: false, error: "Benutzer nicht gefunden." };
  if (user.passwordHash) return { ok: false, error: "Das Konto ist bereits aktiviert." };
  const mail = await issueInvitation(user.id, admin.id, admin.name);
  revalidatePath("/admin/benutzer");
  return { ok: true, message: "Neue Einladung erstellt – der bisherige Link ist ungültig.", mail };
}

/** Eingeladene Person vergibt ihr Passwort – danach ist das Konto aktiv und sie ist angemeldet. */
export async function acceptInvitationAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const token = String(fd.get("token") ?? "");
  const user = await findInvitation(token);
  if (!user) return { ok: false, error: "Der Einladungslink ist ungültig oder abgelaufen. Bitte fordern Sie eine neue Einladung an." };
  const name = String(fd.get("name") ?? "").trim();
  const department = departmentFromForm(fd.get("department"), user.department);
  const phone = String(fd.get("phone") ?? "").trim() || null;
  const password = String(fd.get("password") ?? "");
  if (name.length < 3) return { ok: false, error: "Bitte geben Sie Ihren vollständigen Namen an." };
  if (department === false) return { ok: false, error: INVALID_DEPARTMENT };
  if (!department) return { ok: false, error: "Bitte wählen Sie Ihre Fachabteilung aus." };
  const issue = passwordPolicyIssue(password);
  if (issue) return { ok: false, error: issue };
  if (password !== String(fd.get("password2") ?? "")) return { ok: false, error: "Die Passwörter stimmen nicht überein." };

  // Bedingtes Update: ein Link kann nur einmal verwendet werden
  const res = await prisma.user.updateMany({
    where: { id: user.id, inviteTokenHash: user.inviteTokenHash, passwordHash: null },
    data: { name, department, phone, passwordHash: await hashPassword(password), inviteTokenHash: null, inviteExpiresAt: null },
  });
  if (res.count !== 1) return { ok: false, error: "Der Einladungslink wurde bereits verwendet." };
  await prisma.auditLog.create({ data: { userId: user.id, action: "EINLADUNG_ANGENOMMEN", details: { email: user.email } } });
  await createSession(user.id);
  redirect(homePathFor(user.role));
}
