/**
 * Integrationstests der Service-Schicht gegen eine echte PostgreSQL-Testdatenbank.
 * Werden nur ausgeführt, wenn TEST_DATABASE_URL gesetzt ist (niemals die Entwicklungsdatenbank verwenden).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const TEST_DB = process.env.TEST_DATABASE_URL;
const d = TEST_DB ? describe : describe.skip;

d("Workflow-Integration (Datenbank)", () => {
  type Svc = typeof import("@/lib/services/requests");
  let svc: Svc;
  let prisma: typeof import("@/lib/db").prisma;
  const users: Record<string, import("@/lib/auth/session").SessionUser> = {};

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DB;
    process.env.STORAGE_DIR = mkdtempSync(path.join(tmpdir(), "investportal-test-"));
    process.env.MAIL_MODE = "test";
    process.env.MAIL_TRANSPORT = "file";
    process.env.MAIL_TEST_RECIPIENTS = "test@asklepios.test";
    svc = await import("@/lib/services/requests");
    prisma = (await import("@/lib/db")).prisma;
    const s = randomUUID().slice(0, 8);
    for (const [key, role] of [["app", "ANTRAGSTELLER"], ["other", "ANTRAGSTELLER"], ["tech", "TECHNIK"], ["km", "KLINIKMANAGEMENT"], ["ek", "EINKAUF"]] as const) {
      const u = await prisma.user.create({ data: { email: `${key}-${s}@asklepios.test`, name: `Test ${key}`, role } });
      users[key] = { id: u.id, email: u.email, name: u.name, role: u.role, isAdmin: false, department: null, phone: null, jobTitle: null };
    }
  });

  async function readyForApproval() {
    const r = await svc.createRequest(users.app, { title: "Testgerät", department: "Test", description: "Beschreibung", justification: "Begründung", urgency: "MITTEL", estimatedPrice: 1000, desiredDeliveryDate: null, category: "MEDIZINTECHNIK" as const }, [], true);
    await svc.takeOver(r.id, users.tech);
    for (const [supplier, price] of [["A", 900], ["B", 1000], ["C", 1100]] as const) {
      await svc.addOffer(r.id, users.tech, { supplier, offerNumber: null, price, offerDate: null, file: null });
    }
    const offers = await prisma.offer.findMany({ where: { requestId: r.id }, orderBy: { createdAt: "asc" } });
    await svc.setPreferredOffer(r.id, users.tech, offers[1].id);
    const cur = await prisma.investmentRequest.findUniqueOrThrow({ where: { id: r.id } });
    await svc.updateTechnikData(r.id, users.tech, {
      version: cur.version, category: cur.category, title: cur.title, department: cur.department, description: cur.description, justification: cur.justification, clinic: cur.clinic,
      costCenter: "4711", requesterName: null, requesterPhone: null, requestDate: null, internalOrderNumber: null, investmentType: "NEUANSCHAFFUNG", location: null, deliveryPoint: null,
      fundingOwn: true, fundingFlatRate: false, fundingIndividual: false, pspElement: null, investPlanNumber: null, costInvestment: 1000, costExternalIt: null, costPlanning: null, costProcurement: null,
      itConnectionRequired: false, imageTransferRequired: false, coordinationRequired: false, coordinationNote: null, manufacturer: null, fewerOffersReason: null, recommendation: "Angebot B",
    });
    await svc.submitForApproval(r.id, users.tech, null);
    return r.id;
  }

  it("Antragsteller sehen keine fremden Anträge", async () => {
    const r = await svc.createRequest(users.app, { title: "Privat", department: "X", description: "d", justification: "j", urgency: "NIEDRIG", estimatedPrice: null, desiredDeliveryDate: null, category: "MEDIZINTECHNIK" as const }, [], true);
    await expect(svc.getRequestForUser(r.id, users.other)).rejects.toThrow(/nicht gefunden/);
    await expect(svc.getRequestForUser(r.id, users.ek)).rejects.toThrow(/nicht gefunden/);
    await expect(svc.getRequestForUser(r.id, users.tech)).resolves.toBeTruthy();
  });

  it("verhindert die Einreichung zur Freigabe ohne Empfehlung", async () => {
    const r = await svc.createRequest(users.app, { title: "Unvollständig", department: "X", description: "d", justification: "j", urgency: "NIEDRIG", estimatedPrice: null, desiredDeliveryDate: null, category: "MEDIZINTECHNIK" as const }, [], true);
    await svc.takeOver(r.id, users.tech);
    await expect(svc.submitForApproval(r.id, users.tech, null)).rejects.toThrow(/nicht vollständig/);
  });

  it("Freigabe sperrt den Antrag, erzeugt finale PDF und dokumentiert die Person", async () => {
    const id = await readyForApproval();
    const r = await prisma.investmentRequest.findUniqueOrThrow({ where: { id } });
    await expect(svc.approve(id, users.km, r.version - 1)).rejects.toThrow(/geändert/); // veraltete Ansicht
    await svc.approve(id, users.km, r.version);
    const full = await svc.getRequestForUser(id, users.km);
    expect(full.status).toBe("FREIGEGEBEN");
    expect(full.lockedAt).toBeTruthy();
    const approval = full.approvals.find((a) => a.decision === "FREIGEGEBEN")!;
    expect(approval.userName).toBe(users.km.name);
    expect(approval.pdfDocumentId).toBeTruthy();
    expect(svc.integrityStatus(full)).toMatchObject({ approved: true, intact: true });
    await expect(svc.approve(id, users.km, full.version)).rejects.toThrow(); // keine zweite Freigabe
    await expect(svc.addCostPosition(id, users.tech, "Nachtrag", 10)).rejects.toThrow(/verantwortliche Bearbeiter/);
  });

  it("Übermittlung an den Einkauf ist keine Bestellung und kann nicht doppelt ausgelöst werden", async () => {
    const id = await readyForApproval();
    const v = (await prisma.investmentRequest.findUniqueOrThrow({ where: { id } })).version;
    await svc.approve(id, users.km, v);
    await svc.sendToPurchasing(id, users.tech, "initial");
    let r = await prisma.investmentRequest.findUniqueOrThrow({ where: { id } });
    expect(r.status).toBe("AN_EINKAUF_UEBERMITTELT");
    await expect(svc.sendToPurchasing(id, users.tech, "initial")).rejects.toThrow();
    await svc.sendToPurchasing(id, users.tech, "copy");
    r = await prisma.investmentRequest.findUniqueOrThrow({ where: { id } });
    expect(r.status).toBe("AN_EINKAUF_UEBERMITTELT");
    const mails = await prisma.emailLog.findMany({ where: { requestId: id } });
    expect(mails).toHaveLength(2);
    expect(mails.every((m) => m.actualTo === "test@asklepios.test")).toBe(true);
    expect(mails.filter((m) => m.isDuplicateCopy)).toHaveLength(1);

    await svc.confirmOrder(id, users.ek, { orderNumber: "4500000001", orderDate: null, expectedDeliveryDate: null });
    r = await prisma.investmentRequest.findUniqueOrThrow({ where: { id } });
    expect(r.status).toBe("BESTELLT");
    const history = await prisma.statusChange.findMany({ where: { requestId: id }, orderBy: { createdAt: "asc" } });
    expect(history.map((h) => h.toStatus)).toEqual(["ENTWURF", "EINGEREICHT", "IN_BEARBEITUNG", "ANGEBOTSEINHOLUNG", "ZUR_FREIGABE", "FREIGEGEBEN", "AN_EINKAUF_UEBERMITTELT", "BESTELLT"]);
  });

  it("Rückfrage und Antwort setzen den Status automatisch", async () => {
    const r = await svc.createRequest(users.app, { title: "Schrank", department: "X", description: "d", justification: "j", urgency: "NIEDRIG", estimatedPrice: null, desiredDeliveryDate: null, category: "MEDIZINTECHNIK" as const }, [], true);
    await svc.takeOver(r.id, users.tech);
    await svc.askQuestion(r.id, users.tech, "Welche Breite?");
    expect((await prisma.investmentRequest.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("RUECKFRAGE_OFFEN");
    await svc.addComment(r.id, users.app, "Maximal 120 cm.", false);
    expect((await prisma.investmentRequest.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("IN_BEARBEITUNG");
    await expect(svc.addComment(r.id, users.app, "intern?", true)).rejects.toThrow();
  });

  it("Ablehnung verlangt eine Begründung und informiert den Antragsteller", async () => {
    const id = await readyForApproval();
    await expect(svc.decide(id, users.km, "REJECT", " ")).rejects.toThrow(/Begründung/);
    await svc.decide(id, users.km, "REJECT", "Kein Budget");
    const n = await prisma.notification.findFirst({ where: { userId: users.app.id, requestId: id, title: { contains: "abgelehnt" } } });
    expect(n).toBeTruthy();
  });

  it("Zurückstellen nimmt den Antrag aus der Bearbeitung, benachrichtigt und lässt sich wieder aktivieren", async () => {
    const r = await svc.createRequest(users.app, { title: "Möbel Station", department: "Test", description: "Neue Möbel", justification: "Verschlissen", urgency: "NIEDRIG", estimatedPrice: 15000, desiredDeliveryDate: null, category: "BETRIEBSTECHNIK" as const }, [], true);
    await svc.takeOver(r.id, users.tech);
    await expect(svc.deferRequest(r.id, users.tech, null)).rejects.toThrow();
    await svc.deferRequest(r.id, users.km, null);
    let cur = await prisma.investmentRequest.findUniqueOrThrow({ where: { id: r.id } });
    expect(cur.status).toBe("ZURUECKGESTELLT");
    expect(cur.statusBeforeHold).toBe("IN_BEARBEITUNG");
    expect(await prisma.notification.count({ where: { requestId: r.id, userId: users.tech.id, title: { contains: "zurückgestellt" } } })).toBe(1);
    expect(await prisma.notification.count({ where: { requestId: r.id, userId: users.app.id, title: { contains: "zurückgestellt" } } })).toBe(1);
    // Technik kann nicht weiterarbeiten
    await expect(svc.addCostPosition(r.id, users.tech, "Montage", 100)).rejects.toThrow();
    await svc.reactivateRequest(r.id, users.km, "Budget vorhanden");
    cur = await prisma.investmentRequest.findUniqueOrThrow({ where: { id: r.id } });
    expect(cur.status).toBe("IN_BEARBEITUNG");
    expect(cur.statusBeforeHold).toBeNull();
    const changes = await prisma.statusChange.findMany({ where: { requestId: r.id }, orderBy: { createdAt: "asc" } });
    expect(changes.map((c) => c.toStatus).slice(-2)).toEqual(["ZURUECKGESTELLT", "IN_BEARBEITUNG"]);
  });

  it("Kollegen derselben Fachabteilung sehen den Antrag, andere nicht", async () => {
    await prisma.user.updateMany({ where: { id: { in: [users.app.id, users.other.id] } }, data: { department: "Kardiologie" } });
    const app = { ...users.app, department: "Kardiologie" };
    const r = await svc.createRequest(app, { title: "EKG", department: "Kardiologie", description: "x", justification: "y", urgency: "MITTEL", estimatedPrice: null, desiredDeliveryDate: null, category: "MEDIZINTECHNIK" as const }, [], true);
    await expect(svc.getRequestForUser(r.id, { ...users.other, department: "Kardiologie" })).resolves.toBeTruthy();
    await expect(svc.getRequestForUser(r.id, { ...users.other, department: "Zentral-OP" })).rejects.toThrow();
    await expect(svc.addComment(r.id, { ...users.other, department: "Kardiologie" }, "Hallo", false)).rejects.toThrow();
    await prisma.user.updateMany({ where: { id: { in: [users.app.id, users.other.id] } }, data: { department: null } });
  });
});
