/**
 * Legt beim Deployment den ersten Administrator an (nur wenn es ihn noch nicht gibt).
 * Werte aus den Umgebungsvariablen ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD.
 * Bestehende Konten werden nie verändert – Passwortänderungen erfolgen in der Benutzerverwaltung.
 *
 * Ausführung: npx tsx --conditions=react-server prisma/bootstrap.ts
 */
import "dotenv/config";
import { prisma } from "../src/lib/db";
import { hashPassword, passwordPolicyIssue } from "../src/lib/auth/password";
import { allowedEmailDomains } from "../src/lib/auth/providers";
import { isAllowedEmail } from "../src/lib/rules";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  const name = process.env.ADMIN_NAME?.trim() || "Administrator";
  const userCount = await prisma.user.count();

  if (!email) {
    if (userCount === 0) {
      throw new Error("Es gibt noch keinen Benutzer. Bitte ADMIN_EMAIL, ADMIN_NAME und ADMIN_PASSWORD als Umgebungsvariablen setzen.");
    }
    console.log("ADMIN_EMAIL nicht gesetzt – kein Administrator angelegt.");
    return;
  }
  if (!isAllowedEmail(email, allowedEmailDomains())) {
    throw new Error(`ADMIN_EMAIL ${email} gehört nicht zu den erlaubten Domains (${allowedEmailDomains().join(", ")}). ALLOWED_EMAIL_DOMAINS anpassen.`);
  }
  if (await prisma.user.findUnique({ where: { email } })) {
    console.log(`Administrator ${email} existiert bereits – unverändert.`);
    return;
  }
  const issue = passwordPolicyIssue(password);
  if (issue) throw new Error(`ADMIN_PASSWORD: ${issue}`);

  const user = await prisma.user.create({
    data: { email, name, role: "KLINIKMANAGEMENT", isAdmin: true, jobTitle: "Klinikmanagement", passwordHash: await hashPassword(password) },
  });
  await prisma.auditLog.create({ data: { userId: user.id, action: "ADMIN_ANGELEGT", details: { email, quelle: "Deployment" } } });
  console.log(`Administrator ${email} angelegt (Rolle Klinikmanagement, Administrator).`);
}

main()
  .catch((e) => {
    console.error(`❌ ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
