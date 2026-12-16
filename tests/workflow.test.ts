import { describe, expect, it } from "vitest";
import { ACTIONS, availableActions, canPerform, resolveTransition, WorkflowError } from "@/lib/workflow/transitions";
import { toApplicantView, isDataEditable, STATUS_LABELS } from "@/lib/workflow/status";
import type { RequestStatus } from "@/generated/prisma/enums";

describe("Statusübergänge", () => {
  it("führt den Standardablauf vom Eingang bis zum Abschluss durch", () => {
    let s: RequestStatus = "ENTWURF";
    s = resolveTransition("SUBMIT", "ANTRAGSTELLER", s);
    expect(s).toBe("EINGEREICHT");
    s = resolveTransition("TAKE_OVER", "TECHNIK", s);
    expect(s).toBe("IN_BEARBEITUNG");
    s = resolveTransition("START_OFFERS", "TECHNIK", s);
    expect(s).toBe("ANGEBOTSEINHOLUNG");
    s = resolveTransition("SUBMIT_FOR_APPROVAL", "TECHNIK", s);
    expect(s).toBe("ZUR_FREIGABE");
    s = resolveTransition("APPROVE", "KLINIKMANAGEMENT", s);
    expect(s).toBe("FREIGEGEBEN");
    s = resolveTransition("SEND_TO_PURCHASING", "TECHNIK", s);
    expect(s).toBe("AN_EINKAUF_UEBERMITTELT");
    s = resolveTransition("CONFIRM_ORDER", "EINKAUF", s);
    expect(s).toBe("BESTELLT");
    s = resolveTransition("SET_DELIVERY_DATE", "EINKAUF", s);
    expect(s).toBe("LIEFERUNG_AUSSTEHEND");
    s = resolveTransition("CONFIRM_DELIVERY", "EINKAUF", s);
    expect(s).toBe("GELIEFERT");
    s = resolveTransition("CLOSE", "TECHNIK", s);
    expect(s).toBe("ABGESCHLOSSEN");
  });

  it("verhindert, dass ein Antrag ohne Freigabe bestellt wird", () => {
    for (const s of ["EINGEREICHT", "IN_BEARBEITUNG", "ZUR_FREIGABE", "ABGELEHNT"] as RequestStatus[]) {
      expect(() => resolveTransition("CONFIRM_ORDER", "EINKAUF", s)).toThrow(WorkflowError);
    }
  });

  it("unterscheidet 'An Einkauf übermittelt' und 'Bestellt'", () => {
    expect(ACTIONS.SEND_TO_PURCHASING.to).toBe("AN_EINKAUF_UEBERMITTELT");
    expect(ACTIONS.SEND_TO_PURCHASING.to).not.toBe("BESTELLT");
  });

  it("erlaubt die Freigabe nur dem Klinikmanagement", () => {
    expect(canPerform("APPROVE", "KLINIKMANAGEMENT", "ZUR_FREIGABE")).toBe(true);
    expect(canPerform("APPROVE", "TECHNIK", "ZUR_FREIGABE")).toBe(false);
    expect(canPerform("APPROVE", "EINKAUF", "ZUR_FREIGABE")).toBe(false);
    expect(canPerform("APPROVE", "ANTRAGSTELLER", "ZUR_FREIGABE")).toBe(false);
  });

  it("verlangt bei Rückgabe und Ablehnung eine Begründung", () => {
    expect(() => resolveTransition("RETURN_FOR_REVISION", "KLINIKMANAGEMENT", "ZUR_FREIGABE")).toThrow(/Begründung/);
    expect(() => resolveTransition("REJECT", "KLINIKMANAGEMENT", "ZUR_FREIGABE", { reason: "  " })).toThrow(/Begründung/);
    expect(resolveTransition("REJECT", "KLINIKMANAGEMENT", "ZUR_FREIGABE", { reason: "Budget erschöpft" })).toBe("ABGELEHNT");
    expect(resolveTransition("RETURN_FOR_REVISION", "KLINIKMANAGEMENT", "ZUR_FREIGABE", { reason: "Angebot fehlt" })).toBe("UEBERARBEITUNG_ERFORDERLICH");
  });

  it("kehrt nach beantworteter Rückfrage in den vorherigen Status zurück", () => {
    expect(resolveTransition("ANSWER_QUESTION", "ANTRAGSTELLER", "RUECKFRAGE_OFFEN", { statusBeforeQuestion: "ANGEBOTSEINHOLUNG", reason: "Antwort" })).toBe("ANGEBOTSEINHOLUNG");
    expect(resolveTransition("ANSWER_QUESTION", "ANTRAGSTELLER", "RUECKFRAGE_OFFEN", { reason: "Antwort" })).toBe("IN_BEARBEITUNG");
  });

  it("lässt nach Freigabe oder Ablehnung keine erneute Entscheidung zu", () => {
    expect(availableActions("KLINIKMANAGEMENT", "FREIGEGEBEN")).not.toContain("APPROVE");
    expect(availableActions("KLINIKMANAGEMENT", "ABGELEHNT")).toEqual([]);
  });

  it("erlaubt nach einer Ablehnung keine weiteren Aktionen", () => {
    for (const role of ["ANTRAGSTELLER", "TECHNIK", "KLINIKMANAGEMENT", "EINKAUF"] as const) {
      expect(availableActions(role, "ABGELEHNT")).toEqual([]);
    }
  });
});

describe("Sicht des Antragstellers", () => {
  it("fasst interne Zwischenstatus zusammen", () => {
    expect(toApplicantView("ANGEBOTSEINHOLUNG").label).toBe("In Bearbeitung");
    expect(toApplicantView("UEBERARBEITUNG_ERFORDERLICH").label).toBe("In Bearbeitung");
    expect(toApplicantView("ANGEBOTSEINHOLUNG").stepIndex).toBe(1);
  });

  it("hebt offene Rückfragen als Handlungsbedarf hervor", () => {
    const v = toApplicantView("RUECKFRAGE_OFFEN");
    expect(v.actionRequired).toBe(true);
    expect(v.stepIndex).toBe(1);
  });

  it("ordnet jeden Status einem gültigen Schritt zu", () => {
    for (const s of Object.keys(STATUS_LABELS) as RequestStatus[]) {
      const v = toApplicantView(s);
      expect(v.stepIndex).toBeGreaterThanOrEqual(-1);
      expect(v.stepIndex).toBeLessThanOrEqual(5);
      expect(v.nextStep.length).toBeGreaterThan(0);
    }
  });

  it("sperrt Antragsdaten ab 'Zur Freigabe'", () => {
    expect(isDataEditable("IN_BEARBEITUNG")).toBe(true);
    expect(isDataEditable("UEBERARBEITUNG_ERFORDERLICH")).toBe(true);
    expect(isDataEditable("ZUR_FREIGABE")).toBe(false);
    expect(isDataEditable("FREIGEGEBEN")).toBe(false);
    expect(isDataEditable("BESTELLT")).toBe(false);
  });
});

describe("Zurückstellen durch das Klinikmanagement", () => {
  it("nur das Klinikmanagement kann laufende Anträge zurückstellen", () => {
    for (const s of ["EINGEREICHT", "IN_BEARBEITUNG", "RUECKFRAGE_OFFEN", "ANGEBOTSEINHOLUNG", "UEBERARBEITUNG_ERFORDERLICH", "ZUR_FREIGABE"] as RequestStatus[]) {
      expect(canPerform("DEFER", "KLINIKMANAGEMENT", s)).toBe(true);
      expect(canPerform("DEFER", "TECHNIK", s)).toBe(false);
    }
    expect(canPerform("DEFER", "KLINIKMANAGEMENT", "FREIGEGEBEN")).toBe(false);
    expect(canPerform("DEFER", "KLINIKMANAGEMENT", "ABGELEHNT")).toBe(false);
  });

  it("Begründung ist optional – Zurückstellen ist keine Ablehnung", () => {
    expect(resolveTransition("DEFER", "KLINIKMANAGEMENT", "IN_BEARBEITUNG")).toBe("ZURUECKGESTELLT");
    const v = toApplicantView("ZURUECKGESTELLT", "IN_BEARBEITUNG");
    expect(v.label).toBe("Zurückgestellt");
    expect(v.rejected).toBe(false);
    expect(v.onHold).toBe(true);
    expect(v.stepIndex).toBe(1);
  });

  it("Wieder aktivieren führt in den Status vor dem Zurückstellen", () => {
    expect(resolveTransition("REACTIVATE", "KLINIKMANAGEMENT", "ZURUECKGESTELLT", { statusBeforeHold: "ZUR_FREIGABE" })).toBe("ZUR_FREIGABE");
    expect(resolveTransition("REACTIVATE", "KLINIKMANAGEMENT", "ZURUECKGESTELLT")).toBe("EINGEREICHT");
    expect(() => resolveTransition("REACTIVATE", "TECHNIK", "ZURUECKGESTELLT")).toThrow(WorkflowError);
  });

  it("zurückgestellte Anträge sind für die Technik nicht bearbeitbar", () => {
    expect(isDataEditable("ZURUECKGESTELLT")).toBe(false);
    expect(availableActions("TECHNIK", "ZURUECKGESTELLT")).toEqual([]);
  });
});

describe("Schlanke Statusdarstellung", () => {
  it("endet bei „An Einkauf übermittelt“", () => {
    expect(toApplicantView("FREIGEGEBEN").label).toBe("Freigegeben");
    for (const s of ["AN_EINKAUF_UEBERMITTELT", "BESTELLT", "GELIEFERT", "ABGESCHLOSSEN"] as RequestStatus[]) {
      expect(toApplicantView(s)).toMatchObject({ label: "An Einkauf übermittelt", stepIndex: 5 });
    }
  });
});
