/**
 * Vorlage „Bedarfsmeldung / Investitionsanforderung“ (Datenblatt KB Bau/Medizintechnik).
 * Das Formular wird mit pdf-lib nachgezeichnet (Aufbau, Beschriftungen, Linien, Kästchen und
 * Kostentabelle wie das Original) und mit den Angaben aus dem Portal gefüllt. Das offizielle Logo
 * wird unverändert aus der freigegebenen Vektordatei übernommen.
 *
 * Koordinaten: Das Layout ist in den Pixelkoordinaten der Formularvorlage (579 × 880, Ursprung oben links)
 * beschrieben und wird über X()/Y() auf DIN A4 umgerechnet – so bleibt es mit der Vorlage vergleichbar.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { columnSums } from "@/lib/costs";
import { sumMoney } from "@/lib/rules";
import { Writer } from "../writer";
import type { ApprovalMark, BedarfsmeldungData, InvestmentPdfData, PdfTemplate, PdfVariant } from "../types";

const A4: [number, number] = [595.28, 841.89];
const X = (px: number) => px * 1.028;
const Y = (py: number) => 834 - (py - 14) * 0.95;

const BLACK = rgb(0, 0, 0);
const GREY = rgb(0.4, 0.4, 0.4);
const MAGENTA = rgb(0.733, 0.086, 0.639); // Sekundärfarbe #bb16a3 wie die Fußzeile des Originals
const LINE = 0.6;

const dateFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
const dtFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
/** Beträge wie im Original immer mit Wert, leere Felder als 0,00 € */
const money = (v: number | null) => eur.format(v ?? 0).replace(/ /g, " ");

export const LOGO_FILE = "public/brand/asklepios-logo.svg";

/** Offizielles Logo (unveränderte Vektordaten) als Pfade in die Seite zeichnen. */
async function drawLogo(page: PDFPage, x: number, top: number, width: number) {
  const svg = await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), LOGO_FILE), "utf8");
  const vb = /viewBox="([\d.\s-]+)"/.exec(svg)?.[1].trim().split(/\s+/).map(Number) ?? [0, 0, 1482.6, 397.301];
  const scale = width / vb[2];
  const color = (fill: string | undefined) => {
    const hex = (fill ?? "#000000").replace("#", "");
    return rgb(parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255);
  };
  const attr = (el: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(el)?.[1];
  // Elemente in Dokumentreihenfolge zeichnen (weiße Flächen liegen über den petrolfarbenen)
  for (const m of svg.matchAll(/<(path|circle)\b[^>]*>/g)) {
    const el = m[0];
    if (m[1] === "path") {
      const d = attr(el, "d");
      if (d) page.drawSvgPath(d, { x, y: top, scale, color: color(attr(el, "fill")), borderWidth: 0 });
    } else {
      const cx = Number(attr(el, "cx")), cy = Number(attr(el, "cy")), r = Number(attr(el, "r"));
      page.drawCircle({ x: x + cx * scale, y: top - cy * scale, size: r * scale, color: color(attr(el, "fill")), borderWidth: 0 });
    }
  }
}

class Form {
  w: Writer;
  constructor(public doc: PDFDocument, public page: PDFPage, public font: PDFFont, public bold: PDFFont) {
    this.w = new Writer(page, font, bold, BLACK);
  }

  text(value: string | null | undefined, px: number, py: number, opts: { size?: number; bold?: boolean; maxPx?: number; align?: "left" | "right" | "center"; color?: ReturnType<typeof rgb>; underline?: boolean } = {}) {
    const f = opts.bold ? this.bold : this.font;
    let t = this.w.clean(value ?? "");
    if (!t) return;
    let size = opts.size ?? 8;
    const max = opts.maxPx ? X(opts.maxPx) : Infinity;
    while (size > 5.5 && f.widthOfTextAtSize(t, size) > max) size -= 0.25;
    while (t.length > 1 && f.widthOfTextAtSize(t, size) > max) t = t.slice(0, -2) + "…";
    const width = f.widthOfTextAtSize(t, size);
    let x = X(px);
    if (opts.align === "right") x -= width;
    if (opts.align === "center") x -= width / 2;
    const y = Y(py);
    this.page.drawText(t, { x, y, size, font: f, color: opts.color ?? BLACK });
    if (opts.underline) this.page.drawLine({ start: { x, y: y - 1.4 }, end: { x: x + width, y: y - 1.4 }, thickness: 0.6, color: opts.color ?? BLACK });
  }

  line(x1: number, y1: number, x2: number, y2: number, thickness = LINE) {
    this.page.drawLine({ start: { x: X(x1), y: Y(y1) }, end: { x: X(x2), y: Y(y2) }, thickness, color: BLACK });
  }

  rect(x1: number, y1: number, x2: number, y2: number, thickness = LINE) {
    this.page.drawRectangle({ x: X(x1), y: Y(y2), width: X(x2) - X(x1), height: Y(y1) - Y(y2), borderColor: BLACK, borderWidth: thickness });
  }

  /** Kontrollkästchen (Kantenlänge 9 px), bei Auswahl mit „X“ */
  box(px: number, py: number, checked: boolean) {
    this.rect(px, py, px + 9, py + 9);
    if (checked) {
      const pad = 1.6;
      const [x1, y1, x2, y2] = [X(px) + pad, Y(py) - pad, X(px + 9) - pad, Y(py + 9) + pad];
      this.page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.9, color: BLACK });
      this.page.drawLine({ start: { x: x1, y: y2 }, end: { x: x2, y: y1 }, thickness: 0.9, color: BLACK });
    }
  }

  /** Mehrzeiliger Text im Bereich (px-Koordinaten); passt er nicht, wird er gekürzt und vollständig in der Anlage wiedergegeben. */
  block(value: string, px: number, pyTop: number, widthPx: number, heightPx: number, label: string) {
    const size = 7.5;
    const top = Y(pyTop) + size + 0.5; // Grundlinie der ersten Zeile liegt auf pyTop
    const h = heightPx * 0.95 + size;
    this.w.block([X(px) - 2, top - h, X(widthPx) + 4, h], value, label, size);
  }
}

function header(f: Form, contact: string) {
  // Kopftabelle: Logo | Titel | Ansprechpartner; darunter Geltungsbereich
  f.rect(22, 22, 557, 90);
  f.line(22, 60, 557, 60);
  f.line(143, 22, 143, 90);
  f.line(467, 22, 467, 90);
  f.text("Bedarfsmeldung / Investitionsanforderung", 305, 48, { size: 12.5, bold: true, align: "center" });
  f.text("Ansprechpartner:", 512, 37, { size: 6.5, align: "center" });
  f.text(contact, 512, 49, { size: 6.5, align: "center", maxPx: 86 });
  f.text("Geltungsbereich:", 82, 72, { size: 6.5, align: "center" });
  f.text("Alle Kliniken", 82, 83, { size: 6.5, align: "center" });
}

function requester(f: Form, d: BedarfsmeldungData) {
  f.text("Anfordernde Stelle / Standort des Gerätes:", 30, 109, { size: 10.5, bold: true, underline: true });
  const L = 30, LV = 122, R = 332, RV = 405;
  const row = (py: number, label: string, value: string | null, x: number, vx: number, maxPx: number, bold = false) => {
    f.text(label, x, py, { size: 7.5, bold: true });
    f.text(value, vx, py, { size: 7.5, bold, maxPx });
  };
  row(124, "Klinik / Standort:", d.clinicSite, L, LV, 205, true);
  row(124, "Datum:", d.date ? dateFmt.format(d.date) : null, R, RV, 145);
  row(138, "Anforderer:", d.requester, L, LV, 205);
  row(152, "Telefon:", d.phone, L, LV, 205);
  row(152, "Kostenstelle:", d.costCenter, R, RV, 145);
  row(166, "CAFM-Auftragsnr.:", d.cafmOrderNumber, L, LV, 205);
  row(166, "PSP-Element:", d.pspElement, R, RV, 145);
  row(180, "Investplan-Nr.:", d.investPlanNumber, L, LV, 205);
  row(180, "Anlieferung:", d.delivery, R, RV, 145);
}

function device(f: Form, d: BedarfsmeldungData) {
  f.text("Angefordertes Gerät:", 30, 205, { size: 10.5, bold: true, underline: true });
  f.text("Geräteart:", 30, 221, { size: 7.5 });
  f.text(d.deviceType, 122, 221, { size: 7.5, maxPx: 425 });
  f.text("Lieferant/Hersteller:", 30, 236, { size: 7.5 });
  f.text(d.supplierManufacturer, 122, 236, { size: 7.5, maxPx: 425 });
  f.text("Begründung:", 30, 251, { size: 7.5 });
  f.block(d.justification, 122, 251, 425, 36, "Begründung");

  // Ersatz / zusätzliches Gerät
  f.box(32, 294, d.investmentType === "ERSATZBESCHAFFUNG");
  f.text("Ersatzbeschaffung für Gerätenummer:", 55, 302, { size: 7.5 });
  f.text(d.replacedDeviceNumber, 205, 302, { size: 7.5, maxPx: 200 });
  const additional = d.investmentType === "NEUANSCHAFFUNG" || d.investmentType === "ERWEITERUNG";
  f.box(32, 309, additional);
  f.text("Zusätzliches Gerät", 55, 317, { size: 7.5 });
  f.box(181, 309, d.investmentType === "NEUANSCHAFFUNG");
  f.text("Neu", 203, 317, { size: 7.5 });
  f.box(181, 323, d.investmentType === "ERWEITERUNG");
  f.text("Erweiterung eines vorhandenen Systems", 203, 331, { size: 7.5 });

  // nein / ja
  const yn = (py: number, label: string, value: boolean) => {
    f.text(label, 30, py, { size: 7.5 });
    f.box(310, py - 8, !value);
    f.text("nein", 322, py, { size: 7.5 });
    f.box(360, py - 8, value);
    f.text("ja", 376, py, { size: 7.5 });
  };
  yn(362, "IT Anbindung erforderlich", d.itConnectionRequired);
  f.text("Ticketnummer:", 402, 362, { size: 7.5 });
  f.line(470, 365, 550, 365, 0.4);
  f.text(d.itTicketNumber, 472, 362, { size: 7.5, maxPx: 76 });
  yn(380, "Bildübertragung erforderlich/muss angepasst werden", d.imageTransferRequired);
  yn(396, "Abstimmung mit der Aufbereitung erforderlich", d.reprocessingCoordinationRequired);
  yn(414, "Abstimmung MPE erforderlich", d.mpeCoordinationRequired);
  f.text("Angebotsnummer Gerät:", 30, 430, { size: 7.5 });
  f.text(d.offerNumber, 122, 430, { size: 7.5, maxPx: 200 });
}

function costs(f: Form, d: BedarfsmeldungData, total: number) {
  const cols = [300, 420, 542];
  f.text("Eigenmittel", cols[0], 445, { size: 7.5, bold: true, align: "right" });
  f.text("pauschale Fördermittel", cols[1], 445, { size: 7.5, bold: true, align: "right" });
  f.text("Einzelförderung", cols[2], 445, { size: 7.5, bold: true, align: "right" });
  f.line(30, 449, 545, 449, 0.4);
  let py = 459;
  for (const r of d.costRows) {
    f.text(r.label, 30, py, { size: 7.5 });
    r.values.forEach((v, i) => f.text(money(v), cols[i], py, { size: 7.5, align: "right" }));
    f.line(30, py + 4, 545, py + 4, 0.4);
    py += 14;
  }
  const split = Object.fromEntries(d.costRows.map((r, i) => [i, r.values]));
  const sums = columnSums({ investment: split[0], externalIt: split[1], planning: split[2], procurement: split[3] } as never);
  f.text("Summe", 30, 516, { size: 7.5, bold: true });
  sums.forEach((v, i) => f.text(money(v), cols[i], 516, { size: 7.5, bold: true, align: "right" }));
  f.line(30, 521, 545, 521, 1);

  f.text("Investitionssumme gesamt", 30, 540, { size: 7.5, bold: true });
  f.line(180, 531, 302, 531, 0.8);
  f.line(180, 545, 302, 545, 0.8);
  f.text(money(total), cols[0], 540, { size: 7.5, bold: true, align: "right" });

  py = 566;
  for (const c of d.internalCosts) {
    f.text(c.label, 30, py, { size: 7.5 });
    f.text(money(c.amount), cols[0], py, { size: 7.5, align: "right" });
    py += 14;
  }
  f.line(30, 601, 302, 601, 0.4);
  f.text("Gesamtsumme AEL-Konzern", 30, 608, { size: 7.5, bold: true });
  f.text(money(sumMoney([total, ...d.internalCosts.map((c) => c.amount)])), cols[0], 608, { size: 7.5, bold: true, align: "right" });
  f.line(30, 612, 302, 612, 0.4);
}

function deviceSelection(f: Form, d: BedarfsmeldungData) {
  f.rect(22, 632, 557, 695);
  f.text("Freigabe der Geräteauswahl", 25, 648, { size: 8.5, bold: true });
  f.text("Standort:", 25, 683, { size: 7.5 });
  f.line(95, 686, 215, 686, 0.4);
  f.text(d.deviceSelectionSite, 97, 683, { size: 7.5, maxPx: 116 });
  f.text("Zentrale:", 295, 683, { size: 7.5 });
  f.line(335, 686, 550, 686, 0.4);
  f.text(d.deviceSelectionCentral, 337, 683, { size: 7.5, maxPx: 210 });
}

const MANDATE =
  "Die ATG und AGH werden hiermit beauftragt, die Beschaffung gemäß der Einkaufsrichtlinie der AGH bzw. nach Prüfung der Wirtschaftlichkeit und Sparsamkeit durchzuführen und den Auftrag im Namen und auf Rechnung der Klinik zu vergeben.";
const BUDGET = "Hiermit wird bestätigt, dass auf dem angegebenen PSP-Element das erforderliche Budget zur Verfügung steht (Sharepointantrag ist gestellt).";

async function approvalBox(f: Form, approval: ApprovalMark | null) {
  f.rect(22, 700, 557, 852);
  f.text("Klinik-GF/GD: Freigabe zur Beschaffung", 25, 715, { size: 8.5, bold: true });
  f.text("Investitionsgüter (>1.000 € netto/ ST) : Investitionen.AEV@Asklepios.com", 288, 709, { size: 4.6 });
  f.text("Wirtschaftsgüter (<1.000 € netto/ST) : Servity (Fragen an innendienst.agh@asklepios.com)", 288, 716, { size: 4.6 });
  f.text("Direktkauf", 25, 744, { size: 8.5, bold: true });
  const size = 9.2;
  let py = 758;
  for (const para of [MANDATE, BUDGET]) {
    for (const l of f.w.wrap(f.w.clean(para), size, X(550) - X(25))) {
      f.text(l, 25, py, { size });
      py += 13.5;
    }
  }
  f.text("Freigabe Klinik-GF/GD:", 32, 842, { size: 7.5, underline: true });
  f.text("Datum :", 178, 842, { size: 7.5, bold: true });
  f.line(218, 845, 285, 845, 0.4);
  f.text("Unterschrift:", 289, 842, { size: 7.5, bold: true });
  f.line(355, 845, 550, 845, 0.4);

  if (!approval) return;
  // Datum automatisch bei der Freigabe, Unterschrift als hinterlegtes Bild
  f.text(dateFmt.format(approval.decidedAt), 220, 842, { size: 7.5, maxPx: 64 });
  if (approval.signatureImage) {
    const img = approval.signatureImage.mimeType === "image/png" ? await f.doc.embedPng(approval.signatureImage.bytes) : await f.doc.embedJpg(approval.signatureImage.bytes);
    const maxW = X(548) - X(358);
    const maxH = 34;
    const scale = Math.min(maxW / img.width, maxH / img.height);
    const width = img.width * scale;
    const height = img.height * scale;
    f.page.drawImage(img, { x: X(358) + (maxW - width) / 2, y: Y(845) + 1, width, height });
  } else {
    f.text(`gez. ${approval.name}`, 358, 842, { size: 7.5, maxPx: 190 });
  }
}

async function render(data: InvestmentPdfData, variant: PdfVariant): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage(A4);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const f = new Form(doc, page, font, bold);
  const d = data.form;
  const approval = variant === "final" ? data.approval : null;

  header(f, d.contact);
  await drawLogo(page, X(36), Y(29), X(98) - X(0));
  f.rect(22, 95, 557, 625);
  requester(f, d);
  device(f, d);
  costs(f, d, data.total);
  deviceSelection(f, d);
  await approvalBox(f, approval);
  f.text("Datenblatt KB Bau/Medizintechnik", 290, 866, { size: 7.5, align: "center", color: MAGENTA });

  // Vermerk außerhalb des Formulars (oben bzw. unten am Seitenrand)
  const small = (t: string, y: number, size = 5.5) => page.drawText(f.w.clean(t), { x: X(22), y, size, font, color: GREY });
  if (approval) {
    small(`${data.number} · Digital freigegeben über das InvestPortal durch ${approval.name}${approval.jobTitle ? ` (${approval.jobTitle})` : ""}, ${approval.email}, am ${dtFmt.format(approval.decidedAt).replace(",", "")} Uhr`, 830);
    small(`Prüfsumme des freigegebenen Datenstands (SHA-256): ${approval.dataHash}. Keine qualifizierte elektronische Signatur.`, 10, 5);
  } else {
    small(`${data.number} · Vorschau aus dem InvestPortal vom ${dtFmt.format(data.generatedAt).replace(",", "")} Uhr – noch nicht freigegeben`, 830);
  }

  // Anlage, falls die Begründung nicht in das Feld passt
  if (f.w.overflow.length) {
    const p = doc.addPage(A4);
    let y = A4[1] - 70;
    const aw = new Writer(p, font, bold, BLACK);
    p.drawText(aw.clean(`Anlage zur Bedarfsmeldung / Investitionsanforderung ${data.number}`), { x: 60, y, size: 12, font: bold, color: BLACK });
    y -= 28;
    for (const o of f.w.overflow) {
      p.drawText(aw.clean(o.label), { x: 60, y, size: 10, font: bold, color: BLACK });
      y -= 6;
      const h = Math.min(y - 70, 500);
      aw.block([60, y - h, 475, h], o.text, o.label);
      y -= h + 20;
    }
  }

  doc.setTitle(`Bedarfsmeldung / Investitionsanforderung ${data.number}`);
  doc.setSubject(data.investment.title);
  doc.setProducer("InvestPortal");
  return doc.save();
}

export const bedarfsmeldungTemplate: PdfTemplate = {
  id: "bedarfsmeldung",
  name: "Bedarfsmeldung / Investitionsanforderung (Datenblatt KB Bau/Medizintechnik)",
  render,
};
