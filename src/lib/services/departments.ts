import "server-only";
import { prisma } from "@/lib/db";

/** Einheitliche Schreibweise: Leerzeichen bereinigen. */
export function cleanDepartment(v: FormDataEntryValue | string | null | undefined): string | null {
  const s = String(v ?? "").trim().replace(/\s+/g, " ");
  return s || null;
}

/** Vorhandene Fachabteilungen aller Benutzer – als Vorschlagsliste. */
export async function departmentSuggestions(): Promise<string[]> {
  const rows = await prisma.user.findMany({ where: { department: { not: null } }, select: { department: true }, distinct: ["department"] });
  const seen = new Map<string, string>();
  for (const r of rows) if (r.department) seen.set(r.department.toLowerCase(), r.department);
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "de"));
}
