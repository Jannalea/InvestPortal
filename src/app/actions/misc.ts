"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { hashPassword, passwordPolicyIssue } from "@/lib/auth/password";
import { allowedEmailDomains } from "@/lib/auth/providers";
import { isAllowedEmail } from "@/lib/rules";
import type { ActionResult } from "@/lib/action-result";
import type { Role } from "@/generated/prisma/enums";

const ROLES: Role[] = ["ANTRAGSTELLER", "TECHNIK", "KLINIKMANAGEMENT", "EINKAUF"];

export async function markAllReadAction(): Promise<void> {
  const user = await requireUser();
  await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
}

export async function createUserAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const name = String(fd.get("name") ?? "").trim();
  const role = String(fd.get("role")) as Role;
  const password = String(fd.get("password") ?? "");
  if (!name) return { ok: false, error: "Name fehlt." };
  if (!isAllowedEmail(email, allowedEmailDomains())) return { ok: false, error: "E-Mail-Domain ist nicht berechtigt." };
  if (!ROLES.includes(role)) return { ok: false, error: "Ungültige Rolle." };
  const issue = passwordPolicyIssue(password);
  if (issue) return { ok: false, error: issue };
  if (await prisma.user.findUnique({ where: { email } })) return { ok: false, error: "E-Mail-Adresse existiert bereits." };
  const u = await prisma.user.create({
    data: { email, name, role, department: String(fd.get("department") ?? "").trim() || null, jobTitle: String(fd.get("jobTitle") ?? "").trim() || null, passwordHash: await hashPassword(password) },
  });
  await prisma.auditLog.create({ data: { userId: admin.id, action: "BENUTZER_ANGELEGT", details: { userId: u.id, email, role } } });
  revalidatePath("/admin/benutzer");
  return { ok: true, message: `Benutzer ${name} angelegt.` };
}

export async function updateUserAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(fd.get("userId"));
  const role = String(fd.get("role")) as Role;
  const active = fd.get("active") === "on";
  const isAdmin = fd.get("isAdmin") === "on";
  const jobTitle = String(fd.get("jobTitle") ?? "").trim() || null;
  if (!ROLES.includes(role)) return { ok: false, error: "Ungültige Rolle." };
  if (id === admin.id && (!active || !isAdmin)) return { ok: false, error: "Sie können sich nicht selbst deaktivieren oder die Administratorrechte entziehen." };
  const before = await prisma.user.findUnique({ where: { id } });
  if (!before) return { ok: false, error: "Benutzer nicht gefunden." };
  await prisma.user.update({ where: { id }, data: { role, active, isAdmin, jobTitle } });
  await prisma.auditLog.create({ data: { userId: admin.id, action: "BENUTZER_GEAENDERT", details: { userId: id, from: { role: before.role, active: before.active, isAdmin: before.isAdmin }, to: { role, active, isAdmin } } } });
  const newPw = String(fd.get("newPassword") ?? "");
  if (newPw) {
    const issue = passwordPolicyIssue(newPw);
    if (issue) return { ok: false, error: issue };
    await prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(newPw) } });
    await prisma.auditLog.create({ data: { userId: admin.id, action: "PASSWORT_ZURUECKGESETZT", details: { userId: id } } });
  }
  revalidatePath("/admin/benutzer");
  return { ok: true, message: "Gespeichert." };
}
