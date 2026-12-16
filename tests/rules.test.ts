import { describe, expect, it } from "vitest";
import { approvalReadinessIssues, calculateTotal, formatRequestNumber, isAllowedEmail, sumMoney, type ApprovalReadinessInput } from "@/lib/rules";
import { hashSnapshot, stableStringify } from "@/lib/hash";
import { parseAddressList, purchasingIdempotencyKey, routeRecipients } from "@/lib/mail/routing";

const ready: ApprovalReadinessInput = {
  title: "Ultraschallgerät",
  department: "Kardiologie",
  description: "Mobiles Ultraschallgerät",
  justification: "Altgerät defekt",
  costCenter: "4711",
  investmentType: "ERSATZBESCHAFFUNG",
  checkingDepartment: "MEDIZINTECHNIK",
  serviceBy: "LIEFERANT",
  deliveryPointType: "MEDIZINTECHNIK",
  fundingOwn: true,
  costInvestment: 45000,
  offerCount: 3,
  preferredOfferId: "o1",
  recommendation: "Angebot B wegen Servicevertrag",
};

describe("Kostenberechnung", () => {
  it("summiert alle Kostenpositionen centgenau", () => {
    expect(calculateTotal({ costInvestment: 0.1, costExternalIt: 0.2, positions: [{ amount: 0.3 }] })).toBe(0.6);
    expect(calculateTotal({ costInvestment: 45000, costPlanning: 1250.5, costProcurement: null })).toBe(46250.5);
    expect(sumMoney([])).toBe(0);
  });
});

describe("Freigabereife", () => {
  it("ist bereit, wenn alle Angaben vorliegen", () => {
    expect(approvalReadinessIssues(ready)).toEqual([]);
  });

  it("verlangt eine Begründung bei weniger als drei Angeboten", () => {
    const issues = approvalReadinessIssues({ ...ready, offerCount: 2 });
    expect(issues.some((i) => i.includes("weniger als 3"))).toBe(true);
    expect(approvalReadinessIssues({ ...ready, offerCount: 2, fewerOffersReason: "Alleinanbieter" })).toEqual([]);
  });

  it("verlangt eine fachliche Empfehlung und ein bevorzugtes Angebot", () => {
    const issues = approvalReadinessIssues({ ...ready, recommendation: " ", preferredOfferId: null });
    expect(issues).toContain("Die fachliche Empfehlung der Technik / Medizintechnik / IT fehlt.");
    expect(issues).toContain("Es wurde kein bevorzugtes Angebot ausgewählt.");
  });

  it("verlangt eine Finanzierung und eine Summe > 0", () => {
    const issues = approvalReadinessIssues({ ...ready, fundingOwn: false, costInvestment: 0 });
    expect(issues.length).toBe(2);
  });
});

describe("Freigabereife nach AGH-Formular", () => {
  it("verlangt Prüfende Abteilung, Serviceleistung und Anlieferstelle", () => {
    const issues = approvalReadinessIssues({ ...ready, checkingDepartment: null, serviceBy: null, deliveryPointType: null });
    expect(issues).toHaveLength(3);
  });
  it("verlangt bei „Sonstige“ eine Angabe", () => {
    expect(approvalReadinessIssues({ ...ready, deliveryPointType: "SONSTIGE", deliveryPoint: "" })).toHaveLength(1);
    expect(approvalReadinessIssues({ ...ready, deliveryPointType: "SONSTIGE", deliveryPoint: "Haus 2" })).toEqual([]);
  });
  it("verlangt ab 100 T€ eine Sharepoint-Antrags-ID", () => {
    expect(approvalReadinessIssues({ ...ready, costInvestment: 100000 }).some((i) => i.includes("Sharepoint"))).toBe(true);
    expect(approvalReadinessIssues({ ...ready, costInvestment: 100000, sharepointId: "SP-1" })).toEqual([]);
  });
});

describe("Antragsnummer", () => {
  it("ist eindeutig formatiert", () => {
    expect(formatRequestNumber(2026, 7)).toBe("INV-2026-0007");
    expect(formatRequestNumber(2026, 12345)).toBe("INV-2026-12345");
  });
});

describe("E-Mail-Domains", () => {
  it("lässt nur berechtigte Domains zu", () => {
    const allowed = ["asklepios.com", "asklepios.test"];
    expect(isAllowedEmail("Max.Muster@Asklepios.com", allowed)).toBe(true);
    expect(isAllowedEmail("max@gmail.com", allowed)).toBe(false);
    expect(isAllowedEmail("max@asklepios.com.evil.de", allowed)).toBe(false);
    expect(isAllowedEmail("@asklepios.com", allowed)).toBe(false);
  });
});

describe("Datenstand-Hash", () => {
  it("ist unabhängig von der Reihenfolge der Schlüssel", () => {
    expect(stableStringify({ b: 1, a: [1, { d: 2, c: 3 }] })).toBe(stableStringify({ a: [1, { c: 3, d: 2 }], b: 1 }));
    expect(hashSnapshot({ a: 1, b: 2 })).toBe(hashSnapshot({ b: 2, a: 1 }));
  });

  it("erkennt nachträgliche Änderungen", () => {
    expect(hashSnapshot({ total: 45000 })).not.toBe(hashSnapshot({ total: 45000.01 }));
  });
});

describe("E-Mail-Testmodus", () => {
  it("leitet im Testmodus an Testempfänger um", () => {
    const r = routeRecipients(["einkauf@asklepios.com"], "test", ["test@asklepios.test"]);
    expect(r).toEqual({ actual: ["test@asklepios.test"], rerouted: true });
  });

  it("blockiert den Testmodus ohne Testempfänger", () => {
    expect(() => routeRecipients(["einkauf@asklepios.com"], "test", [])).toThrow(/blockiert/);
  });

  it("versendet im Live-Modus an die echten Empfänger", () => {
    expect(routeRecipients(["einkauf@asklepios.com"], "live", []).actual).toEqual(["einkauf@asklepios.com"]);
  });

  it("verwendet je Freigabe genau einen Idempotenzschlüssel", () => {
    expect(purchasingIdempotencyKey("r1", "a1")).toBe(purchasingIdempotencyKey("r1", "a1"));
    expect(purchasingIdempotencyKey("r1", "a1")).not.toBe(purchasingIdempotencyKey("r1", "a2"));
    expect(parseAddressList("a@x.de; b@x.de ,")).toEqual(["a@x.de", "b@x.de"]);
  });
});

import { formatDate, formatEuro, parseMoney } from "@/lib/format";
describe("Formatierung", () => {
  it("nutzt TT.MM.JJJJ und Euro", () => {
    expect(formatDate(new Date("2026-03-05T10:00:00Z"))).toBe("05.03.2026");
    expect(formatEuro(1234.5).replace(/\s/g, " ")).toBe("1.234,50 €");
  });
  it("liest deutsche Beträge ein", () => {
    expect(parseMoney("1.234,56")).toBe(1234.56);
    expect(parseMoney("45000")).toBe(45000);
    expect(parseMoney("")).toBeNull();
    expect(() => parseMoney("-5")).toThrow();
  });
});

import { renderInvestmentPdf } from "@/lib/pdf";
import type { InvestmentPdfData } from "@/lib/pdf/types";
describe("PDF-Erzeugung", () => {
  const data: InvestmentPdfData = {
    number: "INV-2026-0001", statusLabel: "Freigegeben", organisation: "Asklepios Klinik Barmbek",
    general: { clinic: "Asklepios Klinik Barmbek", department: "Kardiologie", costCenter: "4410", requesterName: "Maria Schulz", requesterEmail: "m@asklepios.test", requesterPhone: null, requestDate: new Date(), submittedAt: new Date(), internalOrderNumber: null, assigneeName: "Thomas Berg" },
    investment: { title: "Gerät mit Umlauten äöüß und Emoji 🚑", description: "x ".repeat(800), justification: "Begründung", typeLabel: "Ersatzbeschaffung", urgencyLabel: "Hoch", categoryLabel: "Medizintechnik", location: null, deliveryPoint: null, manufacturer: null },
    financing: { own: true, flatRate: false, individual: false, pspElement: "I.1", investPlanNumber: null },
    costs: [{ label: "Investitionsgut", amount: 1234.5 }], total: 1234.5,
    offers: [{ supplier: "A", offerNumber: "1", price: 1234.5, offerDate: null, preferred: true }],
    fewerOffersReason: "Alleinanbieter", supplier: "A",
    technical: { itConnectionRequired: true, imageTransferRequired: false, coordinationRequired: false, coordinationNote: null, recommendation: "A" },
    agh: {
      clinic: "Asklepios Klinik Barmbek", department: "Kardiologie", costCenter: "4410", requesterName: "Maria Schulz", phone: "040 1818", date: new Date(),
      definition: "Gerät mit Umlauten äöüß und Emoji 🚑: " + "sehr lange Beschreibung ".repeat(60), justification: "Begründung",
      checkingDepartment: "MEDIZINTECHNIK", checkingDepartmentOther: null, investmentType: "ERSATZBESCHAFFUNG", investPlanNumber: "IP-1", investPlanSum: 50000,
      supplier: "A", offerNumber: "1", offerSum: 1234.5, sharepointId: null, serviceBy: "LIEFERANT", deliveryPointType: "SONSTIGE", deliveryPointOther: "Warenannahme Haus 1",
      pspElement: "I.1", ledgerAccount: "0700000", roiCalculated: false, controllingEditor: "Controlling",
    },
    approval: { decision: "FREIGEGEBEN", name: "Janna Böhe", jobTitle: "Klinikmanagement", userId: "u1", email: "j@asklepios.test", decidedAt: new Date(), dataHash: "a".repeat(64), method: "FREIGABEVERMERK" },
    generatedAt: new Date(),
  };
  it("erzeugt ein gültiges PDF auch mit Sonderzeichen und mehrseitigem Inhalt", async () => {
    const bytes = await renderInvestmentPdf(data, "final");
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(2000);
  });
  it("füllt das Original-Formular, entfernt die Formularfelder und fügt die Unterschrift ein", async () => {
    const { PDFDocument } = await import("pdf-lib");
    // 1×1-PNG als Unterschriftsbild
    const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64"));
    const bytes = await renderInvestmentPdf({ ...data, approval: { ...data.approval!, signatureImage: { bytes: png, mimeType: "image/png" } } }, "final");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getForm().getFields()).toHaveLength(0);
    expect(doc.getPageCount()).toBe(2); // Anlage wegen langer Definition
    expect(doc.getTitle()).toContain("INV-2026-0001");
  });
});
