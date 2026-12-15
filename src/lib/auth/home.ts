import type { Role } from "@/generated/prisma/enums";

/** Startseite je Rolle */
export function homePathFor(role: Role): string {
  switch (role) {
    case "TECHNIK":
      return "/technik";
    case "KLINIKMANAGEMENT":
      return "/freigaben";
    case "EINKAUF":
      return "/einkauf";
    default:
      return "/antraege";
  }
}
