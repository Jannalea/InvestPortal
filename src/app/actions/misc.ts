"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { hashPassword, passwordPolicyIssue } from "@/lib/auth/password";
import type { ActionResult } from "@/lib/action-result";
import type { Role } from "@/generated/prisma/enums";
import { deleteUser } from "@/lib/services/users";
import { ServiceError } from "@/lib/services/errors";
import { departmentFromForm, INVALID_DEPARTMENT } from "@/lib/services/departments";

const ROLES: Role[] = ["ANTRAGSTELLER", "TECHNIK", "KLINIKMANAGEMENT", "EINKAUF"]; // EINKAUF nur für bestehende Konten

export async function markAllReadAction(): Promise<void> {
  const user = await requireUser();
  await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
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
  const department = departmentFromForm(fd.get("department"), before.department);
  if (department === false) return { ok: false, error: INVALID_DEPARTMENT };
  await prisma.user.update({ where: { id }, data: { role, active, isAdmin, jobTitle, department } });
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

export async function deleteUserAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    const r = await deleteUser(admin.id, String(fd.get("userId") ?? ""));
    revalidatePath("/admin/benutzer");
    return { ok: true, message: r.mode === "entfernt" ? `${r.name} wurde gelöscht.` : `${r.name} wurde gelöscht. Der Name bleibt im Verlauf bestehender Anträge sichtbar.` };
  } catch (e) {
    if (e instanceof ServiceError) return { ok: false, error: e.message };
    throw e;
  }
}
