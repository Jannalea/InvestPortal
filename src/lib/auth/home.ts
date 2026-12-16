import type { Role } from "@/generated/prisma/enums";

/** Startseite je Rolle */
export function homePathFor(role: Role): string {
  switch (role) {
    case "TECHNIK":
      return "/technik";
    case "KLINIKMANAGEMENT":
      return "/freigaben";
    default:
      return "/antraege";
  }
}
