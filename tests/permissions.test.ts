import { describe, expect, it } from "vitest";
import { actionDeniedReason, canDeleteDocument, canEditTechnikData, canViewInternal, canViewRequest, canUploadDocument, canComment, type Actor, type RequestRef } from "@/lib/permissions";
import { effectiveRoles, hasRole } from "@/lib/roles";

const applicant: Actor = { id: "u-app", role: "ANTRAGSTELLER" };
const otherApplicant: Actor = { id: "u-other", role: "ANTRAGSTELLER" };
const tech: Actor = { id: "u-tech", role: "TECHNIK" };
const tech2: Actor = { id: "u-tech2", role: "TECHNIK" };
const km: Actor = { id: "u-km", role: "KLINIKMANAGEMENT" };
const purchasing: Actor = { id: "u-ek", role: "EINKAUF" };

const req = (over: Partial<RequestRef> = {}): RequestRef => ({ applicantId: "u-app", assigneeId: "u-tech", status: "IN_BEARBEITUNG", ...over });

describe("Sichtbarkeit", () => {
  it("Antragsteller sehen nur eigene Anträge", () => {
    expect(canViewRequest(applicant, req())).toBe(true);
    expect(canViewRequest(otherApplicant, req())).toBe(false);
  });

  it("Technik und Klinikmanagement sehen alle eingereichten Anträge, aber keine fremden Entwürfe", () => {
    expect(canViewRequest(tech2, req())).toBe(true);
    expect(canViewRequest(km, req())).toBe(true);
    expect(canViewRequest(tech, req({ status: "ENTWURF" }))).toBe(false);
  });

  it("Einkauf sieht nur freigegebene Anträge", () => {
    expect(canViewRequest(purchasing, req({ status: "ZUR_FREIGABE" }))).toBe(false);
    expect(canViewRequest(purchasing, req({ status: "ABGELEHNT" }))).toBe(false);
    expect(canViewRequest(purchasing, req({ status: "FREIGEGEBEN" }))).toBe(true);
    expect(canViewRequest(purchasing, req({ status: "BESTELLT" }))).toBe(true);
  });

  it("Antragsteller sehen keine internen Inhalte", () => {
    expect(canViewInternal(applicant, req())).toBe(false);
    expect(canViewInternal(tech, req())).toBe(true);
    expect(canComment(applicant, req(), true)).toBe(false);
    expect(canComment(applicant, req(), false)).toBe(true);
    expect(canComment(otherApplicant, req(), false)).toBe(false);
  });
});

describe("Bearbeitung", () => {
  it("nur der verantwortliche Bearbeiter darf Technikdaten ändern", () => {
    expect(canEditTechnikData(tech, req())).toBe(true);
    expect(canEditTechnikData(tech2, req())).toBe(false);
    expect(canEditTechnikData(km, req())).toBe(false);
  });

  it("nach Einreichung zur Freigabe ist keine Bearbeitung mehr möglich", () => {
    expect(canEditTechnikData(tech, req({ status: "ZUR_FREIGABE" }))).toBe(false);
    expect(canEditTechnikData(tech, req({ status: "FREIGEGEBEN" }))).toBe(false);
  });

  it("Antragsteller dürfen bis zur Freigabeeinreichung Dokumente ergänzen", () => {
    expect(canUploadDocument(applicant, req({ status: "RUECKFRAGE_OFFEN" }))).toBe(true);
    expect(canUploadDocument(applicant, req({ status: "FREIGEGEBEN" }))).toBe(false);
    expect(canUploadDocument(otherApplicant, req())).toBe(false);
  });
});

describe("Aktionen", () => {
  it("nur der Antragsteller beantwortet Rückfragen", () => {
    const r = req({ status: "RUECKFRAGE_OFFEN" });
    expect(actionDeniedReason("ANSWER_QUESTION", applicant, r)).toBeNull();
    expect(actionDeniedReason("ANSWER_QUESTION", tech, r)).not.toBeNull();
  });

  it("nur der verantwortliche Bearbeiter reicht zur Freigabe ein", () => {
    expect(actionDeniedReason("SUBMIT_FOR_APPROVAL", tech, req())).toBeNull();
    expect(actionDeniedReason("SUBMIT_FOR_APPROVAL", tech2, req())).toMatch(/verantwortliche Bearbeiter/);
  });

  it("jede Technik-Person kann einen Antrag übernehmen", () => {
    expect(actionDeniedReason("TAKE_OVER", tech2, req({ status: "EINGEREICHT", assigneeId: null }))).toBeNull();
    expect(actionDeniedReason("TAKE_OVER", applicant, req({ status: "EINGEREICHT", assigneeId: null }))).not.toBeNull();
  });

  it("eine einzige berechtigte Person genügt für die Freigabe", () => {
    expect(actionDeniedReason("APPROVE", km, req({ status: "ZUR_FREIGABE" }))).toBeNull();
  });

  it("Klinikmanagement darf über eigene Anträge entscheiden – sonst niemand", () => {
    const own = req({ status: "ZUR_FREIGABE", applicantId: km.id });
    expect(actionDeniedReason("APPROVE", km, own)).toBeNull();
    expect(actionDeniedReason("REJECT", km, own)).toBeNull();
    const ownTech = req({ status: "ZUR_FREIGABE", applicantId: tech.id });
    expect(actionDeniedReason("APPROVE", tech, ownTech)).not.toBeNull();
  });

  it("Technik kann stellvertretend den Bestellstatus erfassen", () => {
    expect(actionDeniedReason("CONFIRM_ORDER", tech2, req({ status: "AN_EINKAUF_UEBERMITTELT" }))).toBeNull();
    expect(actionDeniedReason("CONFIRM_ORDER", applicant, req({ status: "AN_EINKAUF_UEBERMITTELT" }))).not.toBeNull();
  });
});

describe("Administrator", () => {
  const admin: Actor = { id: "u-admin", role: "ANTRAGSTELLER", isAdmin: true };

  it("hat die Rechte aller Rollen", () => {
    expect(hasRole(admin, "TECHNIK")).toBe(true);
    expect(hasRole(admin, "KLINIKMANAGEMENT")).toBe(true);
    expect(effectiveRoles(admin)).toEqual(["ANTRAGSTELLER", "TECHNIK", "KLINIKMANAGEMENT", "EINKAUF"]);
    expect(hasRole(km, "TECHNIK")).toBe(false);
    expect(effectiveRoles(km)).toEqual(["KLINIKMANAGEMENT"]);
  });

  it("sieht alle eingereichten Anträge und interne Inhalte, aber keine fremden Entwürfe", () => {
    expect(canViewRequest(admin, req())).toBe(true);
    expect(canViewInternal(admin, req())).toBe(true);
    expect(canViewRequest(admin, req({ status: "ENTWURF" }))).toBe(false);
  });

  it("darf freigeben und als verantwortlicher Bearbeiter Technik-Daten pflegen", () => {
    expect(actionDeniedReason("APPROVE", admin, req({ status: "ZUR_FREIGABE" }))).toBeNull();
    expect(canEditTechnikData(admin, req({ assigneeId: admin.id }))).toBe(true);
  });
});

describe("Fachabteilung", () => {
  const kardio1: Actor = { id: "u-k1", role: "ANTRAGSTELLER", department: "Kardiologie" };
  const kardio2: Actor = { id: "u-k2", role: "ANTRAGSTELLER", department: " kardiologie " };
  const op: Actor = { id: "u-op", role: "ANTRAGSTELLER", department: "Zentral-OP" };
  const fromK1 = (status: RequestRef["status"] = "IN_BEARBEITUNG"): RequestRef => ({ applicantId: kardio1.id, assigneeId: null, status, applicant: { department: "Kardiologie" } });

  it("Antragsteller sehen eingereichte Anträge ihrer Fachabteilung", () => {
    expect(canViewRequest(kardio2, fromK1())).toBe(true);
    expect(canViewRequest(op, fromK1())).toBe(false);
  });

  it("Entwürfe bleiben privat, interne Inhalte bleiben verborgen", () => {
    expect(canViewRequest(kardio2, fromK1("ENTWURF"))).toBe(false);
    expect(canViewInternal(kardio2, fromK1())).toBe(false);
  });

  it("Kollegen lesen nur mit – keine Nachrichten, Uploads oder Antworten", () => {
    expect(canComment(kardio2, fromK1(), false)).toBe(false);
    expect(canComment(kardio1, fromK1(), false)).toBe(true);
    expect(canUploadDocument(kardio2, fromK1())).toBe(false);
    expect(actionDeniedReason("ANSWER_QUESTION", kardio2, fromK1("RUECKFRAGE_OFFEN"))).not.toBeNull();
  });

  it("ohne hinterlegte Fachabteilung nur eigene Anträge", () => {
    const none: Actor = { id: "u-x", role: "ANTRAGSTELLER", department: null };
    expect(canViewRequest(none, { ...fromK1(), applicant: { department: null } })).toBe(false);
  });
});

describe("Technik ist auch Antragsteller", () => {
  it("Technik kann eigene Anträge einreichen und anschließend selbst übernehmen", () => {
    const own = req({ applicantId: tech.id, assigneeId: null, status: "ENTWURF" });
    expect(actionDeniedReason("SUBMIT", tech, own)).toBeNull();
    const submitted = { ...own, status: "EINGEREICHT" as const };
    expect(actionDeniedReason("TAKE_OVER", tech, submitted)).toBeNull();
    expect(canEditTechnikData(tech, { ...submitted, assigneeId: tech.id, status: "IN_BEARBEITUNG" })).toBe(true);
  });
});

describe("Dokumente löschen", () => {
  const doc = (over: Partial<{ uploadedById: string; kind: string; linked: boolean }> = {}) => ({ uploadedById: "u-app", kind: "SONSTIGES", linked: false, ...over });
  it("Antragsteller löschen eigene Uploads, solange Uploads erlaubt sind", () => {
    expect(canDeleteDocument(applicant, req(), doc())).toBe(true);
    expect(canDeleteDocument(applicant, req(), doc({ uploadedById: "u-tech" }))).toBe(false);
    expect(canDeleteDocument(applicant, req({ status: "ZUR_FREIGABE" }), doc())).toBe(false);
  });
  it("der verantwortliche Bearbeiter löscht alle Uploads, andere nicht", () => {
    expect(canDeleteDocument(tech, req(), doc())).toBe(true);
    expect(canDeleteDocument(tech2, req(), doc())).toBe(false);
    expect(canDeleteDocument(km, req(), doc())).toBe(false);
  });
  it("freigegebene PDF und Angebotsdokumente sind nie löschbar", () => {
    expect(canDeleteDocument(tech, req(), doc({ kind: "ANTRAG_FINAL" }))).toBe(false);
    expect(canDeleteDocument(tech, req(), doc({ linked: true }))).toBe(false);
  });
});
