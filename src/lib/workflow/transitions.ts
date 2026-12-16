/**
 * Workflow-Engine: Welche Aktion darf wer in welchem Status ausführen,
 * und in welchen Status führt sie? Statusänderungen sind ausschließlich
 * über diese Aktionen möglich – direkte Statuswechsel gibt es nicht.
 */
import type { RequestStatus, Role } from "@/generated/prisma/enums";

export type WorkflowAction =
  | "SUBMIT"
  | "TAKE_OVER"
  | "ASSIGN"
  | "ASK_QUESTION"
  | "ANSWER_QUESTION"
  | "START_OFFERS"
  | "SUBMIT_FOR_APPROVAL"
  | "APPROVE"
  | "RETURN_FOR_REVISION"
  | "REJECT"
  | "SEND_TO_PURCHASING"
  | "CONFIRM_ORDER"
  | "SET_DELIVERY_DATE"
  | "CONFIRM_DELIVERY"
  | "CLOSE"
  | "DEFER"
  | "REACTIVATE";

export interface ActionDefinition {
  label: string;
  roles: readonly Role[];
  from: readonly RequestStatus[];
  /** Zielstatus; "PREVIOUS" = Status vor der Rückfrage, "BEFORE_HOLD" = Status vor dem Zurückstellen, null = keine Statusänderung */
  to: RequestStatus | "PREVIOUS" | "BEFORE_HOLD" | null;
  /** Begründung / Kommentar ist Pflicht */
  requiresReason?: boolean;
}

const TECHNIK_WORK: readonly RequestStatus[] = ["IN_BEARBEITUNG", "ANGEBOTSEINHOLUNG", "UEBERARBEITUNG_ERFORDERLICH"];

/** Status, aus denen das Klinikmanagement einen Antrag zurückstellen kann (laufende Bearbeitung vor der Entscheidung). */
export const DEFERRABLE_STATUSES: readonly RequestStatus[] = ["EINGEREICHT", ...TECHNIK_WORK, "RUECKFRAGE_OFFEN", "ZUR_FREIGABE"];

export const ACTIONS: Record<WorkflowAction, ActionDefinition> = {
  SUBMIT: { label: "Antrag einreichen", roles: ["ANTRAGSTELLER", "TECHNIK", "KLINIKMANAGEMENT", "EINKAUF"], from: ["ENTWURF"], to: "EINGEREICHT" },
  TAKE_OVER: { label: "Antrag übernehmen", roles: ["TECHNIK"], from: ["EINGEREICHT", ...TECHNIK_WORK, "RUECKFRAGE_OFFEN"], to: "IN_BEARBEITUNG" },
  ASSIGN: { label: "Bearbeiter zuweisen", roles: ["TECHNIK"], from: ["EINGEREICHT", ...TECHNIK_WORK, "RUECKFRAGE_OFFEN"], to: "IN_BEARBEITUNG" },
  ASK_QUESTION: { label: "Rückfrage stellen", roles: ["TECHNIK"], from: ["EINGEREICHT", ...TECHNIK_WORK], to: "RUECKFRAGE_OFFEN", requiresReason: true },
  ANSWER_QUESTION: { label: "Rückfrage beantworten", roles: ["ANTRAGSTELLER", "TECHNIK", "KLINIKMANAGEMENT", "EINKAUF"], from: ["RUECKFRAGE_OFFEN"], to: "PREVIOUS", requiresReason: true },
  START_OFFERS: { label: "Angebotseinholung starten", roles: ["TECHNIK"], from: ["IN_BEARBEITUNG", "UEBERARBEITUNG_ERFORDERLICH"], to: "ANGEBOTSEINHOLUNG" },
  SUBMIT_FOR_APPROVAL: { label: "Zur Freigabe einreichen", roles: ["TECHNIK"], from: TECHNIK_WORK, to: "ZUR_FREIGABE" },
  APPROVE: { label: "Freigeben", roles: ["KLINIKMANAGEMENT"], from: ["ZUR_FREIGABE"], to: "FREIGEGEBEN" },
  RETURN_FOR_REVISION: { label: "Zur Überarbeitung zurückgeben", roles: ["KLINIKMANAGEMENT"], from: ["ZUR_FREIGABE"], to: "UEBERARBEITUNG_ERFORDERLICH", requiresReason: true },
  REJECT: { label: "Ablehnen", roles: ["KLINIKMANAGEMENT"], from: ["ZUR_FREIGABE"], to: "ABGELEHNT", requiresReason: true },
  SEND_TO_PURCHASING: { label: "An Einkauf übermitteln", roles: ["TECHNIK", "KLINIKMANAGEMENT"], from: ["FREIGEGEBEN"], to: "AN_EINKAUF_UEBERMITTELT" },
  // Bestellung kann auch direkt nach Freigabe erfasst werden (z. B. wenn der Einkauf den Antrag auf anderem Weg erhielt)
  CONFIRM_ORDER: { label: "Bestellung bestätigen", roles: ["EINKAUF", "TECHNIK"], from: ["FREIGEGEBEN", "AN_EINKAUF_UEBERMITTELT"], to: "BESTELLT" },
  SET_DELIVERY_DATE: { label: "Liefertermin erfassen", roles: ["EINKAUF", "TECHNIK"], from: ["BESTELLT", "LIEFERUNG_AUSSTEHEND"], to: "LIEFERUNG_AUSSTEHEND" },
  CONFIRM_DELIVERY: { label: "Lieferung bestätigen", roles: ["EINKAUF", "TECHNIK"], from: ["BESTELLT", "LIEFERUNG_AUSSTEHEND"], to: "GELIEFERT" },
  CLOSE: { label: "Vorgang abschließen", roles: ["TECHNIK"], from: ["GELIEFERT"], to: "ABGESCHLOSSEN" },
  // Zurückstellen ist ausdrücklich keine Ablehnung: Der Antrag bleibt dokumentiert und kann jederzeit wieder aufgenommen werden.
  DEFER: { label: "Zurückstellen", roles: ["KLINIKMANAGEMENT"], from: DEFERRABLE_STATUSES, to: "ZURUECKGESTELLT" },
  REACTIVATE: { label: "Wieder aktivieren", roles: ["KLINIKMANAGEMENT"], from: ["ZURUECKGESTELLT"], to: "BEFORE_HOLD" },
};

export class WorkflowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WorkflowError";
  }
}

/** role: eine Rolle oder – bei Administratoren – alle Rollen, deren Rechte ausgeübt werden dürfen. */
export function canPerform(action: WorkflowAction, role: Role | readonly Role[], status: RequestStatus): boolean {
  const def = ACTIONS[action];
  return roleAllowed(def.roles, role) && def.from.includes(status);
}

function roleAllowed(allowed: readonly Role[], role: Role | readonly Role[]): boolean {
  return (Array.isArray(role) ? role : [role]).some((r) => allowed.includes(r));
}

/**
 * Ermittelt den Zielstatus einer Aktion oder wirft einen WorkflowError,
 * wenn die Aktion in diesem Status bzw. für diese Rolle unzulässig ist.
 */
export function resolveTransition(
  action: WorkflowAction,
  role: Role | readonly Role[],
  status: RequestStatus,
  opts: { statusBeforeQuestion?: RequestStatus | null; statusBeforeHold?: RequestStatus | null; reason?: string | null } = {},
): RequestStatus {
  const def = ACTIONS[action];
  if (!roleAllowed(def.roles, role)) {
    throw new WorkflowError(`Deine Rolle ist für die Aktion „${def.label}“ nicht berechtigt.`);
  }
  if (!def.from.includes(status)) {
    throw new WorkflowError(`Die Aktion „${def.label}“ ist im aktuellen Status nicht zulässig.`);
  }
  if (def.requiresReason && !opts.reason?.trim()) {
    throw new WorkflowError(`Für die Aktion „${def.label}“ ist eine Begründung erforderlich.`);
  }
  if (def.to === "PREVIOUS") {
    return opts.statusBeforeQuestion ?? "IN_BEARBEITUNG";
  }
  if (def.to === "BEFORE_HOLD") {
    return opts.statusBeforeHold ?? "EINGEREICHT";
  }
  return def.to ?? status;
}

/** Alle Aktionen, die eine Rolle im gegebenen Status ausführen darf. */
export function availableActions(role: Role, status: RequestStatus): WorkflowAction[] {
  return (Object.keys(ACTIONS) as WorkflowAction[]).filter((a) => canPerform(a, role, status));
}
