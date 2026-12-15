/**
 * Rollenprüfung (reine Logik).
 * Administratoren haben die Rechte ALLER Rollen (Technik, Klinikmanagement, Einkauf, Antragsteller)
 * und zusätzlich die Benutzerverwaltung.
 */
import type { Role } from "@/generated/prisma/enums";

export interface RoleHolder {
  role: Role;
  isAdmin?: boolean;
}

export const ALL_ROLES: readonly Role[] = ["ANTRAGSTELLER", "TECHNIK", "KLINIKMANAGEMENT", "EINKAUF"];

/** true, wenn der Benutzer eine der Rollen hat – Administratoren immer. */
export function hasRole(user: RoleHolder, ...roles: Role[]): boolean {
  return Boolean(user.isAdmin) || roles.includes(user.role);
}

/** Alle Rollen, deren Rechte der Benutzer ausüben darf. */
export function effectiveRoles(user: RoleHolder): Role[] {
  return user.isAdmin ? [...ALL_ROLES] : [user.role];
}
