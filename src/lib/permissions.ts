/**
 * Berechtigungsregeln (reine Logik). Werden serverseitig vor jeder
 * Datenabfrage und jeder Aktion geprüft – nie nur in der Oberfläche.
 */
import type { RequestStatus, Role } from "@/generated/prisma/enums";
import { ACTIONS, type WorkflowAction } from "./workflow/transitions";
import { isDataEditable } from "./workflow/status";
import { hasRole } from "./roles";

export interface Actor {
  id: string;
  role: Role;
  isAdmin?: boolean;
}

export interface RequestRef {
  applicantId: string;
  assigneeId: string | null;
  status: RequestStatus;
}

const PURCHASING_VISIBLE: readonly RequestStatus[] = [
  "FREIGEGEBEN",
  "AN_EINKAUF_UEBERMITTELT",
  "BESTELLT",
  "LIEFERUNG_AUSSTEHEND",
  "GELIEFERT",
  "ABGESCHLOSSEN",
];

export function isStaff(role: Role): boolean {
  return role === "TECHNIK" || role === "KLINIKMANAGEMENT" || role === "EINKAUF";
}

/** Fachpersonal (Technik, Klinikmanagement, Einkauf) oder Administrator. */
export function isStaffActor(actor: Actor): boolean {
  return Boolean(actor.isAdmin) || isStaff(actor.role);
}

export function isOwner(actor: Actor, req: RequestRef): boolean {
  return actor.id === req.applicantId;
}

export function canViewRequest(actor: Actor, req: RequestRef): boolean {
  if (isOwner(actor, req)) return true;
  // Administratoren und Klinikmanagement/Technik sehen alles außer fremden Entwürfen
  if (actor.isAdmin) return req.status !== "ENTWURF";
  switch (actor.role) {
    case "TECHNIK":
    case "KLINIKMANAGEMENT":
      // Entwürfe anderer Personen sind privat
      return req.status !== "ENTWURF";
    case "EINKAUF":
      return PURCHASING_VISIBLE.includes(req.status);
    default:
      return false;
  }
}

/** Darf interne Inhalte (interne Kommentare, Angebote, Kosten, Bearbeitungsdetails) sehen? */
export function canViewInternal(actor: Actor, req: RequestRef): boolean {
  return isStaffActor(actor) && canViewRequest(actor, req);
}

/** Darf die erweiterten Antragsdaten (Kosten, Finanzierung, Angebote …) bearbeiten? */
export function canEditTechnikData(actor: Actor, req: RequestRef): boolean {
  return hasRole(actor, "TECHNIK") && req.assigneeId === actor.id && isDataEditable(req.status);
}

/** Antragsteller darf eigenen Entwurf bearbeiten. */
export function canEditDraft(actor: Actor, req: RequestRef): boolean {
  return isOwner(actor, req) && req.status === "ENTWURF";
}

const APPLICANT_UPLOAD_STATUSES: readonly RequestStatus[] = [
  "ENTWURF",
  "EINGEREICHT",
  "IN_BEARBEITUNG",
  "RUECKFRAGE_OFFEN",
  "ANGEBOTSEINHOLUNG",
  "UEBERARBEITUNG_ERFORDERLICH",
];

export function canUploadDocument(actor: Actor, req: RequestRef): boolean {
  if (canEditTechnikData(actor, req)) return true;
  return isOwner(actor, req) && APPLICANT_UPLOAD_STATUSES.includes(req.status);
}

export function canComment(actor: Actor, req: RequestRef, internal: boolean): boolean {
  if (!canViewRequest(actor, req)) return false;
  if (internal) return isStaffActor(actor);
  return true;
}

/**
 * Prüft Rolle, Status UND fachliche Zuständigkeit für eine Workflow-Aktion.
 * Liefert null bei Erfolg, sonst eine deutschsprachige Begründung.
 */
export function actionDeniedReason(action: WorkflowAction, actor: Actor, req: RequestRef): string | null {
  const def = ACTIONS[action];
  if (!canViewRequest(actor, req)) return "Sie haben keinen Zugriff auf diesen Antrag.";
  if (!def.roles.some((r) => hasRole(actor, r))) return `Ihre Rolle ist für „${def.label}“ nicht berechtigt.`;
  if (!def.from.includes(req.status)) return `„${def.label}“ ist im aktuellen Status nicht zulässig.`;

  switch (action) {
    case "SUBMIT":
    case "ANSWER_QUESTION":
      if (!isOwner(actor, req)) return "Nur der Antragsteller kann diese Aktion ausführen.";
      break;
    case "ASK_QUESTION":
    case "START_OFFERS":
    case "SUBMIT_FOR_APPROVAL":
    case "CLOSE":
      if (req.assigneeId !== actor.id) return "Nur der verantwortliche Bearbeiter kann diese Aktion ausführen.";
      break;
    case "TAKE_OVER":
      if (req.assigneeId === actor.id) return "Sie sind bereits verantwortlicher Bearbeiter.";
      break;
    // APPROVE / RETURN_FOR_REVISION / REJECT: nur Klinikmanagement (über die Rolle geprüft) –
    // das Klinikmanagement darf auch über eigene Anträge entscheiden.
    default:
      break;
  }
  return null;
}

export function canPerformAction(action: WorkflowAction, actor: Actor, req: RequestRef): boolean {
  return actionDeniedReason(action, actor, req) === null;
}
