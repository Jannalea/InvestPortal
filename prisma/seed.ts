/**
 * Beispieldaten für den Prototyp.
 * Die Anträge werden über die echte Service-Schicht (Workflow-Engine) erzeugt,
 * damit Statushistorie, Freigabevermerke, PDFs und Protokolle realistisch sind.
 *
 * Ausführung: npm run db:seed   (läuft mit --conditions=react-server)
 */
import "dotenv/config";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { prisma } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth/password";
import * as svc from "../src/lib/services/requests";
import { splitFromLegacy } from "../src/lib/costs";
import type { SessionUser } from "../src/lib/auth/session";
import type { Role } from "../src/generated/prisma/enums";

const DAY = 86_400_000;

async function main() {
  if ((await prisma.user.count()) > 0) {
    console.log("Datenbank enthält bereits Benutzer – Seed wird übersprungen. (Zurücksetzen: npm run db:reset)");
    return;
  }
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 10) throw new Error("SEED_PASSWORD (mind. 10 Zeichen) muss in .env gesetzt sein.");
  const passwordHash = await hashPassword(password);

  const mk = async (email: string, name: string, role: Role, extra: { department?: string; phone?: string; jobTitle?: string; isAdmin?: boolean } = {}): Promise<SessionUser> => {
    const u = await prisma.user.create({ data: { email, name, role, passwordHash, ...extra } });
    return { id: u.id, email: u.email, name: u.name, role: u.role, isAdmin: u.isAdmin, department: u.department, phone: u.phone, jobTitle: u.jobTitle };
  };

  await mk("admin@asklepios.test", "Test-Administrator", "ANTRAGSTELLER", { isAdmin: true, department: "IT" });
  const schulz = await mk("m.schulz@asklepios.test", "Maria Schulz", "ANTRAGSTELLER", { department: "Kardiologie", phone: "040 1818-82 4410" });
  const yilmaz = await mk("k.yilmaz@asklepios.test", "Kemal Yilmaz", "ANTRAGSTELLER", { department: "Zentral-OP", phone: "040 1818-82 3120" });
  const berg = await mk("t.berg@asklepios.test", "Thomas Berg", "TECHNIK", { department: "Medizintechnik", phone: "040 1818-82 2050", jobTitle: "Medizintechnik" });
  const wagner = await mk("s.wagner@asklepios.test", "Sabine Wagner", "TECHNIK", { department: "Betriebstechnik", phone: "040 1818-82 2051", jobTitle: "Technik" });
  const boehe = await mk("j.boehe@asklepios.test", "Janna Böhe", "KLINIKMANAGEMENT", { jobTitle: "Klinikmanagement", isAdmin: true });
  const krause = await mk("d.krause@asklepios.test", "Dr. Daniel Krause", "KLINIKMANAGEMENT", { jobTitle: "Geschäftsführende Direktion" });
  const einkauf = await mk("einkauf@asklepios.test", "Einkauf Barmbek", "EINKAUF", { department: "Sonstige" });

  /** Verschiebt alle bisherigen Ereignisse eines Antrags in die Vergangenheit (für realistische Zeitachsen). */
  const age = async (requestId: string, days: number) => {
    const ms = days * DAY;
    await prisma.$executeRaw`UPDATE "InvestmentRequest" SET "createdAt" = "createdAt" - (${ms} * interval '1 millisecond'), "submittedAt" = "submittedAt" - (${ms} * interval '1 millisecond'), "updatedAt" = "updatedAt" - (${ms} * interval '1 millisecond') WHERE id = ${requestId}`;
    for (const table of ["StatusChange", "Comment", "AuditLog", "Document", "Notification", "Offer"]) {
      await prisma.$executeRawUnsafe(`UPDATE "${table}" SET "createdAt" = "createdAt" - (${ms} * interval '1 millisecond') WHERE "requestId" = $1`, requestId);
    }
  };

  const offerPdf = async (supplier: string, number: string, price: number) => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText(`${supplier}`, { x: 50, y: 780, size: 18, font });
    page.drawText(`Angebot Nr. ${number} (Beispieldokument)`, { x: 50, y: 750, size: 12, font });
    page.drawText(`Angebotspreis: ${price.toLocaleString("de-DE", { style: "currency", currency: "EUR" })}`, { x: 50, y: 720, size: 12, font });
    return new File([Buffer.from(await doc.save())], `Angebot_${number}.pdf`, { type: "application/pdf" });
  };

  type Offer = { supplier: string; number: string; price: number; daysAgo: number };
  const fullTechnikData = async (id: string, tech: SessionUser, data: Partial<svc.TechnikDataInput>, offers: Offer[], preferredIdx: number) => {
    for (const o of offers) {
      await svc.addOffer(id, tech, { supplier: o.supplier, offerNumber: o.number, price: o.price, offerDate: new Date(Date.now() - o.daysAgo * DAY), file: await offerPdf(o.supplier, o.number, o.price) });
    }
    const r = await prisma.investmentRequest.findUniqueOrThrow({ where: { id }, include: { offers: { orderBy: { createdAt: "asc" } } } });
    if (preferredIdx >= 0) await svc.setPreferredOffer(id, tech, r.offers[preferredIdx].id);
    const cur = await prisma.investmentRequest.findUniqueOrThrow({ where: { id } });
    await svc.updateTechnikData(id, tech, {
      version: cur.version,
      category: cur.category,
      title: cur.title,
      department: cur.department,
      description: cur.description,
      justification: cur.justification,
      clinic: cur.clinic,
      costCenter: null,
      requesterName: cur.requesterName,
      requesterPhone: cur.requesterPhone,
      requestDate: cur.requestDate,
      internalOrderNumber: null,
      investmentType: null,
      location: null,
      deliveryPoint: null,
      fundingOwn: false,
      fundingFlatRate: false,
      fundingIndividual: false,
      pspElement: null,
      investPlanNumber: null,
      costInvestment: null,
      costExternalIt: null,
      costPlanning: null,
      costProcurement: null,
      itConnectionRequired: false,
      imageTransferRequired: false,
      coordinationRequired: false,
      coordinationNote: null,
      manufacturer: null,
      fewerOffersReason: null,
      recommendation: null,
      // Formular „Bedarfsmeldung / Investitionsanforderung“
      replacedDeviceNumber: data.investmentType === "ERSATZBESCHAFFUNG" ? `GN-${cur.number.slice(-4)}` : null,
      itTicketNumber: data.itConnectionRequired ? `IT-${cur.number.slice(-4)}` : null,
      reprocessingCoordinationRequired: false,
      mpeCoordinationRequired: cur.category === "MEDIZINTECHNIK",
      costInternalProject: null,
      costInternalIt: null,
      costInternalPlanning: null,
      deviceSelectionSite: null,
      deviceSelectionCentral: null,
      ...data,
      // Kostenmatrix aus Zeilensummen und Finanzierungsart
      costSplit: splitFromLegacy({
        costInvestment: data.costInvestment ?? null, costExternalIt: data.costExternalIt ?? null, costPlanning: data.costPlanning ?? null, costProcurement: data.costProcurement ?? null,
        fundingOwn: !!data.fundingOwn, fundingFlatRate: !!data.fundingFlatRate, fundingIndividual: !!data.fundingIndividual,
      }),
    });
  };

  const create = (u: SessionUser, title: string, department: string, description: string, justification: string, urgency: svc.ApplicantInput["urgency"], estimatedPrice: number | null, submit = true) =>
    svc.createRequest(u, { title, department, description, justification, urgency, category: categoryFor(title), estimatedPrice, quantity: 1, desiredDeliveryDate: null }, [], submit);
  const categoryFor = (title: string): svc.ApplicantInput["category"] => (/Medikamentenschrank|Kaffee|Patientenstuhl/.test(title) ? "BETRIEBSTECHNIK" : "MEDIZINTECHNIK");

  // 1) Neu eingereicht
  const r1 = await create(schulz, "Mobiles Ultraschallgerät", "Kardiologie", "Kompaktes, mobiles Ultraschallgerät mit Cardio-Sonde für bettseitige Untersuchungen auf Station.", "Das bisherige Gerät wird mit der Funktionsdiagnostik geteilt; Wartezeiten für Patientinnen und Patienten verlängern sich dadurch erheblich.", "HOCH", 35000);
  await age(r1.id, 2);

  // 2) In Bearbeitung mit einem Angebot
  const r2 = await create(yilmaz, "OP-Leuchte Saal 3", "Zentral-OP", "LED-Doppelleuchte mit Kamerasystem für OP-Saal 3.", "Bestehende Halogenleuchte ist 16 Jahre alt, Ersatzteile sind nicht mehr verfügbar.", "HOCH", 60000);
  await age(r2.id, 9);
  await svc.takeOver(r2.id, berg);
  await age(r2.id, 5);
  await svc.addOffer(r2.id, berg, { supplier: "Medilight GmbH", offerNumber: "ML-2026-1187", price: 58900, offerDate: new Date(Date.now() - 2 * DAY), file: await offerPdf("Medilight GmbH", "ML-2026-1187", 58900) });
  await age(r2.id, 1);

  // 3) Rückfrage offen
  const r3 = await create(schulz, "Medikamentenschrank Station 4B", "Kardiologie", "Abschließbarer Medikamentenschrank mit Kühlfach.", "Der vorhandene Schrank bietet zu wenig Platz; BtM-Fach entspricht nicht mehr den Vorgaben.", "MITTEL", 4500);
  await age(r3.id, 12);
  await svc.takeOver(r3.id, wagner);
  await age(r3.id, 4);
  await svc.askQuestion(r3.id, wagner, "Bitte ergänzen Sie die benötigten Abmessungen. Wie viel Platz steht am Aufstellort zur Verfügung?");
  await age(r3.id, 3);

  // 4) Zur Freigabe
  const r4 = await create(yilmaz, "Endoskopieturm Gastroenterologie", "Endoskopie", "Vollständiger Endoskopieturm inkl. Videoprozessor, Lichtquelle, Monitor und Insufflator.", "Ersatz des Bestandsgeräts (Baujahr 2012) nach wiederholten Ausfällen; Untersuchungen mussten mehrfach abgesagt werden.", "KRITISCH", 120000);
  await age(r4.id, 30);
  await svc.takeOver(r4.id, berg);
  await age(r4.id, 6);
  await fullTechnikData(r4.id, berg, {
    costCenter: "1011130601", internalOrderNumber: "MT-2026-0412", investmentType: "ERSATZBESCHAFFUNG", location: "Endoskopie, Raum E 2.14", deliveryPoint: "Warenannahme Haus 1", manufacturer: "EndoVision AG",
    fundingFlatRate: true, pspElement: "S-MT-101-00032-1-1", pspProject: "AEM SP - MT (Ersatz/", investPlanNumber: "IP-2026-031",
    costInvestment: 118400, costExternalIt: 3200, itConnectionRequired: true, imageTransferRequired: true, coordinationRequired: true, coordinationNote: "Abstimmung mit IT (PACS-Anbindung) und Hygiene erfolgt.",
    recommendation: "Empfehlung: Angebot EndoVision AG. Nicht das günstigste Angebot, jedoch vollständige Kompatibilität mit den vorhandenen Endoskopen (ca. 45.000 € Folgekosten vermieden) und 5 Jahre Vollservice inklusive.",
  }, [
    { supplier: "EndoVision AG", number: "EV-88213", price: 118400, daysAgo: 10 },
    { supplier: "Medoscope GmbH", number: "MS/26/551", price: 109900, daysAgo: 9 },
    { supplier: "Nordmed Systems", number: "NMS-4471", price: 124300, daysAgo: 7 },
  ], 0);
  await age(r4.id, 5);
  await svc.submitForApproval(r4.id, berg, "Bitte um zeitnahe Entscheidung – Ausfallrisiko des Bestandsgeräts.");
  await age(r4.id, 1);

  // 5) Freigegeben (noch nicht an Einkauf übermittelt)
  const r5 = await create(schulz, "12-Kanal-EKG-Gerät", "Kardiologie", "Tragbares 12-Kanal-EKG mit Auswertungssoftware.", "Bestandsgerät defekt, Reparatur unwirtschaftlich (Kostenvoranschlag 2.800 €).", "HOCH", 6000);
  await age(r5.id, 25);
  await svc.takeOver(r5.id, wagner);
  await age(r5.id, 4);
  await fullTechnikData(r5.id, wagner, {
    costCenter: "1011130301", investmentType: "ERSATZBESCHAFFUNG", location: "Station 4B, Funktionsraum", deliveryPoint: "Station 4B", manufacturer: "CardioTec",
    fundingOwn: true, pspElement: "S-MT-101-00032-2-2", pspProject: "PFM SP - MT (Ersatz/", costInvestment: 5480, itConnectionRequired: true,
    fewerOffersReason: "Rahmenvertrag der Asklepios-Gruppe mit CardioTec; zweites Vergleichsangebot zur Plausibilisierung eingeholt.",
    recommendation: "Beschaffung über Rahmenvertrag (CardioTec) empfohlen; einheitliche Geräteflotte im Haus.",
  }, [
    { supplier: "CardioTec Deutschland", number: "RV-2026-0091", price: 5480, daysAgo: 12 },
    { supplier: "MediSupply Nord", number: "AN-55120", price: 5890, daysAgo: 11 },
  ], 0);
  await age(r5.id, 6);
  await svc.submitForApproval(r5.id, wagner, null);
  await age(r5.id, 3);
  const r5full = await prisma.investmentRequest.findUniqueOrThrow({ where: { id: r5.id } });
  await svc.approve(r5.id, boehe, r5full.version);

  // 6) Bestellt, Lieferung ausstehend
  const r6 = await create(yilmaz, "Patientenmonitore Aufwachraum (4 Stück)", "Anästhesie", "Vier Patientenmonitore inkl. Zentrale für den Aufwachraum.", "Erweiterung des Aufwachraums um vier Bettplätze.", "MITTEL", 48000);
  await age(r6.id, 60);
  await svc.takeOver(r6.id, berg);
  await age(r6.id, 7);
  await fullTechnikData(r6.id, berg, {
    costCenter: "1011125101", investmentType: "ERWEITERUNG", location: "Aufwachraum, Ebene 2", deliveryPoint: "Warenannahme Haus 1", manufacturer: "VitalSign",
    fundingIndividual: true, pspElement: "S-MT-101-00033-1-1", pspProject: "AEM SP - MT (Neu/Inn", investPlanNumber: "IP-2026-012",
    costInvestment: 41200, costExternalIt: 2400, costPlanning: 1800, itConnectionRequired: true,
    recommendation: "Angebot VitalSign: Kompatibel mit vorhandener Monitoring-Zentrale, günstigstes wirtschaftliches Gesamtpaket.",
  }, [
    { supplier: "VitalSign Medical", number: "VS-10293", price: 41200, daysAgo: 40 },
    { supplier: "Monitoring Solutions GmbH", number: "MSG-2026-77", price: 43900, daysAgo: 39 },
    { supplier: "Hanse Medizintechnik", number: "HMT-4410", price: 44750, daysAgo: 38 },
  ], 0);
  await prisma.costPosition.create({ data: { requestId: r6.id, label: "Montage Deckenhalterungen", amount: 1350, sortOrder: 0 } });
  await age(r6.id, 10);
  await svc.submitForApproval(r6.id, berg, null);
  await age(r6.id, 6);
  const r6full = await prisma.investmentRequest.findUniqueOrThrow({ where: { id: r6.id } });
  await svc.approve(r6.id, krause, r6full.version);
  await svc.markSentToPurchasing(r6.id, berg);

  // 7) Geliefert und abgeschlossen
  const r7 = await create(schulz, "Defibrillator mit AED-Modus", "Kardiologie", "Defibrillator mit AED- und manuellem Modus, inkl. Wandhalterung.", "Gerät hat Laufzeitende laut Herstellervorgabe erreicht.", "KRITISCH", 18000);
  await age(r7.id, 90);
  await svc.takeOver(r7.id, wagner);
  await age(r7.id, 3);
  await fullTechnikData(r7.id, wagner, {
    costCenter: "1011130301", investmentType: "ERSATZBESCHAFFUNG", location: "Station 4B, Flur", deliveryPoint: "Station 4B", manufacturer: "Lifeline",
    fundingOwn: true, pspElement: "S-MT-101-00033-2-2", pspProject: "PFM SP - MT (Neu/Inn", costInvestment: 16900,
    recommendation: "Angebot Lifeline: identisches Modell wie Bestandsgeräte im Haus, keine zusätzliche Schulung erforderlich.",
  }, [
    { supplier: "Lifeline Medical", number: "LL-2026-0034", price: 16900, daysAgo: 80 },
    { supplier: "RescueTec", number: "RT-9921", price: 15800, daysAgo: 80 },
    { supplier: "Notfallmedizin Hamburg", number: "NMH-26-18", price: 17950, daysAgo: 79 },
  ], 0);
  await age(r7.id, 4);
  await svc.submitForApproval(r7.id, wagner, null);
  await age(r7.id, 2);
  const r7full = await prisma.investmentRequest.findUniqueOrThrow({ where: { id: r7.id } });
  await svc.approve(r7.id, boehe, r7full.version);
  await svc.markSentToPurchasing(r7.id, boehe);

  // 8) Abgelehnt
  const r8 = await create(yilmaz, "Kaffeevollautomat Aufenthaltsraum OP", "Zentral-OP", "Kaffeevollautomat für den Aufenthaltsraum des OP-Personals.", "Verbesserung der Pausensituation im Schichtdienst.", "NIEDRIG", 3500);
  await age(r8.id, 20);
  await svc.takeOver(r8.id, wagner);
  await fullTechnikData(r8.id, wagner, {
    costCenter: "1011125401", investmentType: "NEUANSCHAFFUNG", fundingOwn: true, costInvestment: 3290,
    fewerOffersReason: "Geringer Betrag; Katalogpreis Büroausstatter.",
    recommendation: "Technisch unkritisch. Bitte Prüfung, ob Investitionsbudget geeignet ist (ggf. Sachkosten).",
  }, [{ supplier: "Büro & Küche Nord", number: "BKN-778", price: 3290, daysAgo: 15 }], 0);
  await age(r8.id, 5);
  await svc.submitForApproval(r8.id, wagner, null);
  await age(r8.id, 2);
  await svc.decide(r8.id, krause, "REJECT", "Keine Investition im Sinne des Investitionsplans. Bitte über das Sachkostenbudget der Abteilung beschaffen.");

  // 9) Entwurf
  await create(schulz, "Elektrischer Patientenstuhl", "Kardiologie", "", "", "NIEDRIG", null, false);

  await prisma.notification.updateMany({ where: { createdAt: { lt: new Date(Date.now() - 3 * DAY) } }, data: { readAt: new Date() } });

  console.log("✔ Beispieldaten angelegt: 8 Benutzer, 9 Anträge in verschiedenen Status.");
  console.log(`  Anmeldung z. B. mit m.schulz@asklepios.test und dem Passwort aus SEED_PASSWORD.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
