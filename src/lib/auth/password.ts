import bcrypt from "bcryptjs";

export const MIN_PASSWORD_LENGTH = 10;

export function passwordPolicyIssue(pw: string): string | null {
  if (pw.length < MIN_PASSWORD_LENGTH) return `Das Passwort muss mindestens ${MIN_PASSWORD_LENGTH} Zeichen lang sein.`;
  if (!/[A-Za-zÄÖÜäöüß]/.test(pw) || !/\d/.test(pw)) return "Das Passwort muss Buchstaben und Ziffern enthalten.";
  return null;
}

export function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 12);
}

export function verifyPassword(pw: string, hash: string): Promise<boolean> {
  return bcrypt.compare(pw, hash);
}

/** Einfache Drosselung fehlgeschlagener Anmeldungen (pro Prozess, für den Prototyp ausreichend). */
const attempts = new Map<string, { count: number; until: number }>();
const MAX_ATTEMPTS = 5;
const LOCK_MS = 5 * 60 * 1000;

export function isLoginLocked(key: string): boolean {
  const a = attempts.get(key);
  return !!a && a.count >= MAX_ATTEMPTS && a.until > Date.now();
}

export function registerLoginFailure(key: string) {
  const a = attempts.get(key);
  const count = a && a.until > Date.now() ? a.count + 1 : 1;
  attempts.set(key, { count, until: Date.now() + LOCK_MS });
}

export function clearLoginFailures(key: string) {
  attempts.delete(key);
}
