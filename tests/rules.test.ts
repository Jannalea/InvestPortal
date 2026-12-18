import { describe, expect, it } from "vitest";
import { approvalReadinessIssues, minimumInvestmentIssue, offerBasisPrice, SERVITY_HINT, calculateTotal, formatRequestNumber, isAllowedEmail, sumMoney, type ApprovalReadinessInput } from "@/lib/rules";
import { hashSnapshot, stableStringify } from "@/lib/hash";
import { columnSums, deriveFromSplit, emptySplit, parseCostSplit, splitFromLegacy } from "@/lib/costs";
import { COST_CENTERS, costCenterLabel, formatCostCenter } from "@/config/costCenters";
import { PSP_ELEMENTS } from "@/config/pspElements";
import { parseAddressList, purchasingIdempotencyKey, routeRecipients } from "@/lib/mail/routing";

const ready: ApprovalReadinessInput = {
  title: "Ultraschallgerät",
  department: "Kardiologie",
  description: "Mobiles Ultraschallgerät",
  justification: "Altgerät defekt",
  costCenter: "4711",
  investmentType: "ERSATZBESCHAFFUNG",
  replacedDeviceNumber: "GN-0815",
  netUnitPrice: 45000,
  fundingOwn: true,
  costInvestment: 45000,
  offerCount: 3,
  offerNetPrice: 44000,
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
    expect(issues.some((i) => i.includes("3 Vergleichsangebote nötig"))).toBe(true);
    expect(approvalReadinessIssues({ ...ready, offerCount: 2, fewerOffersReason: "Alleinanbieter" })).toEqual([]);
  });

  it("verlangt drei Angebote erst ab 5.000 € Investitionssumme", () => {
    // maßgeblich ist der Netto-Angebotspreis der Firma, nicht die Investitionssumme inkl. IT-Anbindung
    expect(approvalReadinessIssues({ ...ready, costInvestment: 4800, costExternalIt: 3000, offerNetPrice: 4800, offerCount: 1 })).toEqual([]);
    expect(approvalReadinessIssues({ ...ready, offerNetPrice: 5000, offerCount: 1 })[0]).toMatch(/Ab 5\.000 €/);
    expect(approvalReadinessIssues({ ...ready, offerNetPrice: null, offerCount: 0 })).toContain("Es liegt kein Angebot vor.");
    expect(offerBasisPrice([{ id: "a", price: 3000 }, { id: "b", price: 6000 }], "a")).toBe(3000);
    expect(offerBasisPrice([{ id: "a", price: 3000 }, { id: "b", price: 6000 }], null)).toBe(6000);
    // Brutto-Angebote werden für die Grenze auf netto zurückgerechnet (19 % MwSt.)
    expect(offerBasisPrice([{ id: "a", price: 5950, gross: true }], "a")).toBe(5000);
    expect(offerBasisPrice([{ id: "a", price: 5900, gross: true }], "a")).toBeCloseTo(4957.98, 2);
  });

  it("verlangt ein bevorzugtes Angebot, aber keine fachliche Empfehlung", () => {
    expect(approvalReadinessIssues({ ...ready, recommendation: " ", preferredOfferId: null })).toEqual(["Es wurde kein bevorzugtes Angebot ausgewählt."]);
  });

  it("verlangt eine Finanzierung und eine Summe > 0", () => {
    const issues = approvalReadinessIssues({ ...ready, fundingOwn: false, costInvestment: 0 });
    expect(issues.length).toBe(2);
  });
});

describe("Freigabereife nach Formular „Bedarfsmeldung / Investitionsanforderung“", () => {
  it("verlangt Ersatz oder zusätzliches Gerät", () => {
    expect(approvalReadinessIssues({ ...ready, investmentType: null })).toHaveLength(1);
    expect(approvalReadinessIssues({ ...ready, investmentType: "NEUANSCHAFFUNG", replacedDeviceNumber: null })).toEqual([]);
  });
  it("verlangt bei Ersatzbeschaffung die Gerätenummer", () => {
    expect(approvalReadinessIssues({ ...ready, replacedDeviceNumber: " " }).some((i) => i.includes("Gerätenummer"))).toBe(true);
  });
  it("verlangt keine Beschreibung mehr (kein Feld des Formulars)", () => {
    expect(approvalReadinessIssues({ ...ready, description: "" })).toEqual([]);
  });
});

describe("Persönliche Ansprache", () => {
  it("nutzt nur den Vornamen, ohne Titel", async () => {
    const { firstName } = await import("@/lib/format");
    expect(firstName("Janna Böhe")).toBe("Janna");
    expect(firstName("Prof. Dr. med. Max Mustermann")).toBe("Max");
    expect(firstName("Anna-Lena Schulz")).toBe("Anna-Lena");
  });
});

describe("Mindestbetrag 1.000 €", () => {
  it("blockiert unter 1.000 € netto pro Stück mit Hinweis auf Servity", () => {
    expect(minimumInvestmentIssue(999.99)).toContain("Servity");
    expect(minimumInvestmentIssue(1000)).toBeNull();
    expect(minimumInvestmentIssue(null)).toBeNull();
    expect(approvalReadinessIssues({ ...ready, netUnitPrice: null })).toEqual([]);
    expect(approvalReadinessIssues({ ...ready, netUnitPrice: 800 })).toEqual([SERVITY_HINT]);
    // maßgeblich ist der Stückpreis, nicht die Gesamtsumme (z. B. 5 Stühle à 400 € = 2.000 €)
    expect(approvalReadinessIssues({ ...ready, netUnitPrice: 400, costInvestment: 2000 })).toEqual([SERVITY_HINT]);
  });
});

describe("Kostenmatrix", () => {
  it("leitet Zeilensummen und Finanzierungsarten ab", () => {
    const split = emptySplit();
    split.investment = [100, 737.8, null];
    split.externalIt = [null, null, 50.1];
    expect(deriveFromSplit(split)).toEqual({ costInvestment: 837.8, costExternalIt: 50.1, costPlanning: null, costProcurement: null, fundingOwn: true, fundingFlatRate: true, fundingIndividual: true });
    expect(columnSums(split)).toEqual([100, 737.8, 50.1]);
  });
  it("übernimmt Altanträge in die erste gewählte Finanzierungsart", () => {
    const split = splitFromLegacy({ costInvestment: 1000, costExternalIt: 200, costPlanning: null, costProcurement: null, fundingOwn: false, fundingFlatRate: true, fundingIndividual: true });
    expect(split.investment).toEqual([null, 1000, null]);
    expect(split.externalIt).toEqual([null, 200, null]);
    expect(parseCostSplit(null)).toBeNull();
    expect(parseCostSplit({ planning: ["5", null, 1] })?.planning).toEqual([5, null, 1]);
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
    expect(parseMoney("1.200")).toBe(1200);
    expect(parseMoney("58.900")).toBe(58900);
    expect(parseMoney("1.5")).toBe(1.5);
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
    form: {
      contact: "Medizintechnik", clinicSite: "Asklepios Klinik Barmbek, Kardiologie", date: new Date(), requester: "Maria Schulz", costCenter: "4410", phone: "040 1818",
      pspElement: "I.1", cafmOrderNumber: "A-1", delivery: "Technik", investPlanNumber: null, deviceType: "Gerät mit Umlauten äöüß und Emoji 🚑",
      supplierManufacturer: "A", justification: "sehr lange Begründung ".repeat(120), investmentType: "ERSATZBESCHAFFUNG", replacedDeviceNumber: "GN-1",
      itConnectionRequired: true, itTicketNumber: "T-1", imageTransferRequired: false, reprocessingCoordinationRequired: false, mpeCoordinationRequired: true, offerNumber: "1",
      costRows: [{ label: "Investitionsgut", values: [1234.5, null, null] }, { label: "IT-Anbindung extern", values: [null, null, null] }, { label: "Planungsleistung extern", values: [null, null, null] }, { label: "Vergabeleistung extern", values: [null, null, null] }],
      internalCosts: [{ label: "Projektleistung Technik", amount: 100 }, { label: "IT-Anbindung intern", amount: null }, { label: "Planungsleistung intern", amount: null }],
      deviceSelectionSite: null, deviceSelectionCentral: null,
    },
    approval: { decision: "FREIGEGEBEN", name: "Janna Böhe", jobTitle: "Klinikmanagement", userId: "u1", email: "j@asklepios.test", decidedAt: new Date(), dataHash: "a".repeat(64), method: "FREIGABEVERMERK" },
    generatedAt: new Date(),
  };
  it("erzeugt ein gültiges PDF auch mit Sonderzeichen und mehrseitigem Inhalt", async () => {
    const bytes = await renderInvestmentPdf(data, "final");
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(2000);
  });
  it("füllt das Formular „Bedarfsmeldung“, fügt die Unterschrift ein und hängt das Angebot an", async () => {
    const { PDFDocument } = await import("pdf-lib");
    // 1×1-PNG als Unterschriftsbild
    const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64"));
    const offer = await PDFDocument.create();
    offer.addPage();
    offer.addPage();
    const offerBytes = await offer.save();
    const bytes = await renderInvestmentPdf({
      ...data,
      approval: { ...data.approval!, signatureImage: { bytes: png, mimeType: "image/png" } },
      attachments: [
        { label: "Angebot A", fileName: "a.pdf", mimeType: "application/pdf", bytes: offerBytes },
        { label: "Foto", fileName: "b.png", mimeType: "image/png", bytes: png },
        { label: "Word", fileName: "c.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: new Uint8Array([1, 2]) },
      ],
    }, "final");
    const doc = await PDFDocument.load(bytes);
    // Formular + Anlage (lange Begründung) + 2 Angebotsseiten + Bild + Hinweisseite
    expect(doc.getPageCount()).toBe(6);
    expect(doc.getTitle()).toContain("INV-2026-0001");
  });
  it("die frühere AGH-Vorlage bleibt verfügbar", async () => {
    const { getTemplate } = await import("@/lib/pdf");
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(await getTemplate("agh").render(data, "final"));
    expect(doc.getForm().getFields()).toHaveLength(0);
    expect(getTemplate().id).toBe("bedarfsmeldung");
  });
});

describe("Kostenstellen und PSP-Elemente", () => {
  it("ordnet der Bezeichnung die Kostenstellennummer zu", () => {
    expect(COST_CENTERS.length).toBe(203);
    expect(costCenterLabel("1011130301")).toBe("Bereich Kardiologie");
    expect(formatCostCenter("1011003103")).toBe("1011003103 – Medizintechnik");
    expect(formatCostCenter("4711")).toBe("4711");
    expect(COST_CENTERS.every((c) => /^\d{10}$/.test(c.number))).toBe(true);
  });
  it("enthält nur PSP-Elemente, die auf -1-1 oder -2-2 enden", () => {
    expect(PSP_ELEMENTS.every((p) => /-(1-1|2-2)$/.test(p.element))).toBe(true);
    expect(PSP_ELEMENTS.filter((p) => p.project.toLowerCase().includes("hav")).map((p) => p.element)).toEqual(["S-HT-101-00028-1-1", "S-HT-101-00028-2-2", "S-MT-101-00045-1-1", "S-MT-101-00045-2-2"]);
  });
});
