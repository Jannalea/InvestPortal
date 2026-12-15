"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { createSession, destroySession } from "@/lib/auth/session";
import { clearLoginFailures, hashPassword, isLoginLocked, passwordPolicyIssue, registerLoginFailure, verifyPassword } from "@/lib/auth/password";
import { registrationEnabled, allowedEmailDomains } from "@/lib/auth/providers";
import { isAllowedEmail } from "@/lib/rules";
import type { ActionResult } from "@/lib/action-result";
import type { Role } from "@/generated/prisma/enums";
import { homePathFor } from "@/lib/auth/home";

function safeNext(next: FormDataEntryValue | null, role: Role): string {
  const s = String(next ?? "");
  return s.startsWith("/") && !s.startsWith("//") && s !== "/" ? s : homePathFor(role);
}

export async function loginAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const ip = (await headers()).get("x-forwarded-for") ?? "local";
  const key = `${email}|${ip}`;

  if (isLoginLocked(key)) return { ok: false, error: "Zu viele fehlgeschlagene Versuche. Bitte warten Sie 5 Minuten." };
  if (!isAllowedEmail(email, allowedEmailDomains())) return { ok: false, error: "Bitte melden Sie sich mit Ihrer dienstlichen E-Mail-Adresse an." };

  const user = await prisma.user.findUnique({ where: { email } });
  const valid = user?.passwordHash && user.active ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !valid) {
    registerLoginFailure(key);
    return { ok: false, error: "E-Mail-Adresse oder Passwort ist nicht korrekt." };
  }
  clearLoginFailures(key);
  await createSession(user.id);
  redirect(safeNext(formData.get("next"), user.role));
}

export async function registerAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const department = String(formData.get("department") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const password = String(formData.get("password") ?? "");
  const password2 = String(formData.get("password2") ?? "");

  if (!registrationEnabled()) return { ok: false, error: "Die Selbstregistrierung ist deaktiviert. Bitte wenden Sie sich an den Administrator." };
  if (name.length < 3) return { ok: false, error: "Bitte geben Sie Ihren vollständigen Namen an." };
  if (!isAllowedEmail(email, allowedEmailDomains())) return { ok: false, error: `Registrierung nur mit berechtigter dienstlicher E-Mail-Adresse (${allowedEmailDomains().map((d) => "@" + d).join(", ")}).` };
  const pwIssue = passwordPolicyIssue(password);
  if (pwIssue) return { ok: false, error: pwIssue };
  if (password !== password2) return { ok: false, error: "Die Passwörter stimmen nicht überein." };
  if (await prisma.user.findUnique({ where: { email } })) return { ok: false, error: "Für diese E-Mail-Adresse existiert bereits ein Konto." };

  const user = await prisma.user.create({ data: { name, email, department, phone, role: "ANTRAGSTELLER", passwordHash: await hashPassword(password) } });
  await prisma.auditLog.create({ data: { userId: user.id, action: "BENUTZER_REGISTRIERT", details: { email } } });
  await createSession(user.id);
  redirect("/antraege");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
