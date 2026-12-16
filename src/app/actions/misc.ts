"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { hashPassword, passwordPolicyIssue } from "@/lib/auth/password";
import type { ActionResult } from "@/lib/action-result";
import type { Role } from "@/generated/prisma/enums";
import { deleteUser } from "@/lib/services/users";
import { removeSignature, saveSignature } from "@/lib/services/signature";
import { ServiceError } from "@/lib/services/errors";
import { departmentFromForm, INVALID_DEPARTMENT } from "@/lib/services/departments";

const ROLES: Role[] = ["ANTRAGSTELLER", "TECHNIK", "KLINIKMANAGEMENT", "EINKAUF"]; // EINKAUF nur für bestehende Konten

/** Meldung aus der Glocke öffnen: als gelesen markieren und zum Antrag springen. */
export async function openNotificationAction(fd: FormData): Promise<void> {
  const user = await requireUser();
  const n = await prisma.notification.findFirst({ where: { id: String(fd.get("id") ?? ""), userId: user.id } });
  if (n && !n.readAt) await prisma.notification.update({ where: { id: n.id }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
  redirect(n?.requestId ? `/antraege/${n.requestId}` : "/benachrichtigungen");
}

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

export async function uploadSignatureAction(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const file = fd.get("signature");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Bitte wählen Sie ein Bild aus." };
  try {
    await saveSignature(user, file);
  } catch (e) {
    if (e instanceof ServiceError) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/unterschrift");
  return { ok: true, message: "Ihre Unterschrift wurde hinterlegt." };
}

export async function removeSignatureAction(_p: ActionResult, _fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  await removeSignature(user);
  revalidatePath("/unterschrift");
  return { ok: true, message: "Ihre Unterschrift wurde entfernt." };
}
