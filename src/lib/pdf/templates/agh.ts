/**
 * Vorlage „AGH-Investitionsanforderung“: Original-Formular der Asklepios Großhandelsgesellschaft mbH
 * (Version 3, Stand 03.01.2023) als unveränderter Hintergrund. Die Angaben werden exakt in die
 * Formularfelder des Originals geschrieben; die Feldpositionen stammen aus dessen AcroForm.
 * Anschließend werden die Formularfelder entfernt, damit die erzeugte PDF nicht mehr bearbeitbar ist.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFArray, PDFDocument, PDFName, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { AghFormData, ApprovalMark, InvestmentPdfData, PdfTemplate, PdfVariant } from "../types";

/** Feldrechtecke (x, y, Breite, Höhe in pt) aus dem AcroForm des Originals. */
const F = {
  // a) Beschaffungsanfrage
  klinik: [147, 695, 127, 17],
  abteilung: [390, 694, 162, 17],
  kostenstelle: [147, 677, 127, 17],
  anforderer: [390, 676, 162, 17],
  telefon: [147, 660, 127, 17],
  datum: [390, 659, 162, 17],
  definition: [74, 617, 478, 27],
  begruendung: [73, 581, 478, 27],
  unterschriftAlCa: [269, 557, 279, 19],
  // b) Inhaltliche Prüfung
  pruefSonstige: [439, 489, 112, 22],
  investplanNr: [163, 448, 107, 17],
  investplanSumme: [390, 448, 161, 22],
  lieferant: [391, 425, 161, 22],
  angebotsnummer: [163, 402, 107, 17],
  angebotssumme: [391, 402, 161, 22],
  sharepoint: [269, 375, 283, 22],
  anlieferSonstige: [440, 327, 112, 22],
  unterschriftPruef: [270, 304, 281, 22],
  // c) Finanzielle Prüfung
  psp: [255, 253, 119, 16],
  sachkonto: [440, 252, 111, 16],
  bearbeiter: [439, 233, 111, 16],
  // d) Auftragsfreigabe Geschäftsführung
  freigabeDatum: [140, 173, 122, 17],
  freigabeUnterschrift: [368, 172, 185, 16],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** Kontrollkästchen (8 × 8 pt) */
const C = {
  pruef: { PFLEGEDIENSTLEITUNG: [165, 491], TECHNIK: [258, 490], MEDIZINTECHNIK: [378, 490] },
  form: { NEUANSCHAFFUNG: [258, 470], ERSATZBESCHAFFUNG: [378, 470], ERWEITERUNG: [498, 470] },
  service: { TECHNIK: [258, 354], MEDIZINTECHNIK: [378, 354], LIEFERANT: [522, 354] },
  anliefer: { TECHNIK: [258, 329], MEDIZINTECHNIK: [378, 329] },
  roi: { ja: [213, 234], nein: [297, 234] },
} as const;

const INK = rgb(0.05, 0.1, 0.35);
const GREY = rgb(0.4, 0.4, 0.4);
const dateFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
const dtFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const money = (v: number | null) => (v === null ? "" : eur.format(v).replace(/ /g, " "));

export const AGH_TEMPLATE_FILE = "src/lib/pdf/templates/agh-investanforderung.pdf";

async function loadTemplate(): Promise<Uint8Array> {
  return readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), AGH_TEMPLATE_FILE));
}

/** Entfernt Formularfelder (Widgets + AcroForm) – der gedruckte Formularinhalt bleibt unverändert. */
function removeFormFields(doc: PDFDocument, page: PDFPage) {
  const annots = page.node.lookup(PDFName.of("Annots"), PDFArray);
  if (annots) {
    const keep = annots.asArray().filter((ref) => {
      const a = doc.context.lookup(ref) as { get?: (n: PDFName) => unknown } | undefined;
      return String(a?.get?.(PDFName.of("Subtype"))) !== "/Widget";
    });
    page.node.set(PDFName.of("Annots"), doc.context.obj(keep));
  }
  doc.catalog.delete(PDFName.of("AcroForm"));
}

class Writer {
  private encodable = new Map<string, boolean>();
  overflow: { label: string; text: string }[] = [];
  constructor(private page: PDFPage, private font: PDFFont, private bold: PDFFont) {}

  clean(text: string, multiline = false): string {
    let out = "";
    for (const ch of text.replace(/\r/g, "").replace(/\t/g, " ")) {
      if (ch === "\n") { out += multiline ? "\n" : " "; continue; }
      let ok = this.encodable.get(ch);
      if (ok === undefined) {
        try { this.font.encodeText(ch); ok = true; } catch { ok = false; }
        this.encodable.set(ch, ok);
      }
      out += ok ? ch : "";
    }
    return out.trim();
  }

  /** Einzeilig in ein Feld schreiben; Schrift wird bei Bedarf bis 6 pt verkleinert, danach gekürzt. */
  line(rect: readonly number[], value: string | null | undefined, size = 9.5) {
    const text = this.clean(value ?? "");
    if (!text) return;
    const [x, y, w, h] = rect;
    let s = size;
    while (s > 6 && this.font.widthOfTextAtSize(text, s) > w - 4) s -= 0.25;
    let t = text;
    while (t.length > 1 && this.font.widthOfTextAtSize(t, s) > w - 4) t = t.slice(0, -2) + "…";
    this.page.drawText(t, { x: x + 2, y: y + 3, size: s, font: this.font, color: INK });
  }

  private wrap(text: string, size: number, width: number): string[] {
    const lines: string[] = [];
    for (const para of text.split("\n")) {
      let cur = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = cur ? `${cur} ${word}` : word;
        if (this.font.widthOfTextAtSize(next, size) <= width) cur = next;
        else {
          if (cur) lines.push(cur);
          cur = word;
          while (this.font.widthOfTextAtSize(cur, size) > width && cur.length > 1) {
            let i = cur.length - 1;
            while (i > 1 && this.font.widthOfTextAtSize(cur.slice(0, i), size) > width) i--;
            lines.push(cur.slice(0, i));
            cur = cur.slice(i);
          }
        }
      }
      lines.push(cur);
    }
    return lines;
  }

  /** Mehrzeilig in ein Feld schreiben; passt der Text auch bei 6 pt nicht, wird er gekürzt und vollständig in der Anlage wiedergegeben. */
  block(rect: readonly number[], value: string, label: string) {
    const text = this.clean(value, true);
    if (!text) return;
    const [x, y, w, h] = rect;
    let size = 9;
    let lines = this.wrap(text, size, w - 4);
    while (size > 6 && lines.length * size * 1.12 > h - 1) {
      size -= 0.25;
      lines = this.wrap(text, size, w - 4);
    }
    const lh = size * 1.12;
    const max = Math.max(1, Math.floor((h - 1) / lh));
    if (lines.length > max) {
      lines = lines.slice(0, max);
      const note = " … (vollständig: Anlage)";
      let last = lines[max - 1];
      while (last.length > 1 && this.font.widthOfTextAtSize(last + note, size) > w - 4) last = last.slice(0, -1);
      lines[max - 1] = last + note;
      this.overflow.push({ label, text });
    }
    let ty = y + h - size - 0.5;
    for (const l of lines) {
      this.page.drawText(l, { x: x + 2, y: ty, size, font: this.font, color: INK });
      ty -= lh;
    }
  }

  check(pos: readonly number[] | undefined) {
    if (!pos) return;
    const [x, y] = pos;
    this.page.drawText("X", { x: x + 0.9, y: y + 0.7, size: 8, font: this.bold, color: INK });
  }

  small(text: string, x: number, y: number, size = 6.5) {
    this.page.drawText(this.clean(text), { x, y, size, font: this.font, color: GREY });
  }
}

async function drawSignature(doc: PDFDocument, page: PDFPage, w: Writer, mark: ApprovalMark) {
  const [x, y, fw] = F.freigabeUnterschrift;
  if (mark.signatureImage) {
    const img = mark.signatureImage.mimeType === "image/png" ? await doc.embedPng(mark.signatureImage.bytes) : await doc.embedJpg(mark.signatureImage.bytes);
    // Platz über der Unterschriftslinie bis knapp unter den Rahmen des Abschnitts d)
    const maxW = fw - 6;
    const maxH = 26;
    const scale = Math.min(maxW / img.width, maxH / img.height);
    const iw = img.width * scale;
    const ih = img.height * scale;
    page.drawImage(img, { x: x + 3, y: y + 1, width: iw, height: ih });
  } else {
    w.line(F.freigabeUnterschrift, `gez. ${mark.name}`);
  }
}

function fillForm(w: Writer, a: AghFormData, approval: ApprovalMark | null) {
  // a) Beschaffungsanfrage
  w.line(F.klinik, a.clinic);
  w.line(F.abteilung, a.department);
  w.line(F.kostenstelle, a.costCenter);
  w.line(F.anforderer, a.requesterName);
  w.line(F.telefon, a.phone);
  w.line(F.datum, a.date ? dateFmt.format(a.date) : "");
  w.block(F.definition, a.definition, "1. Definition Investitionsgut");
  w.block(F.begruendung, a.justification, "2. Begründung Beschaffungsanfrage");

  // b) Inhaltliche Prüfung
  if (a.checkingDepartment === "SONSTIGE") w.line(F.pruefSonstige, a.checkingDepartmentOther || "Sonstige");
  else if (a.checkingDepartment) w.check(C.pruef[a.checkingDepartment]);
  if (a.investmentType) w.check(C.form[a.investmentType]);
  w.line(F.investplanNr, a.investPlanNumber);
  w.line(F.investplanSumme, money(a.investPlanSum));
  w.line(F.lieferant, a.supplier);
  w.line(F.angebotsnummer, a.offerNumber);
  w.line(F.angebotssumme, money(a.offerSum));
  w.line(F.sharepoint, a.sharepointId);
  if (a.serviceBy) w.check(C.service[a.serviceBy]);
  if (a.deliveryPointType === "SONSTIGE") w.line(F.anlieferSonstige, a.deliveryPointOther || "Sonstige");
  else if (a.deliveryPointType) w.check(C.anliefer[a.deliveryPointType]);

  // c) Finanzielle Prüfung
  w.line(F.psp, a.pspElement);
  w.line(F.sachkonto, a.ledgerAccount);
  if (a.roiCalculated !== null) w.check(a.roiCalculated ? C.roi.ja : C.roi.nein);
  w.line(F.bearbeiter, a.controllingEditor);

  // d) Auftragsfreigabe Geschäftsführung – Datum automatisch bei der Freigabe
  if (approval) w.line(F.freigabeDatum, dateFmt.format(approval.decidedAt));
}

async function render(data: InvestmentPdfData, variant: PdfVariant): Promise<Uint8Array> {
  const doc = await PDFDocument.load(await loadTemplate());
  const page = doc.getPage(0);
  removeFormFields(doc, page);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const w = new Writer(page, font, bold);
  const approval = variant === "final" ? data.approval : null;

  fillForm(w, data.agh, approval);
  if (approval) await drawSignature(doc, page, w, approval);

  // Nachweis im freien Bereich unter dem Formular (verändert das Formular selbst nicht)
  if (approval) {
    w.small(`${data.number} · Digital freigegeben über das InvestPortal durch ${approval.name}${approval.jobTitle ? ` (${approval.jobTitle})` : ""}, ${approval.email}, am ${dtFmt.format(approval.decidedAt).replace(",", "")} Uhr`, 70, 62);
    w.small(`Prüfsumme des freigegebenen Datenstands (SHA-256): ${approval.dataHash}. Keine qualifizierte elektronische Signatur.`, 70, 53, 5.5);
  } else {
    w.small(`${data.number} · Vorschau aus dem InvestPortal vom ${dtFmt.format(data.generatedAt).replace(",", "")} Uhr – noch nicht freigegeben`, 70, 62);
  }

  // Anlage, falls Texte nicht in die Formularfelder passen
  if (w.overflow.length) {
    const p = doc.addPage([page.getWidth(), page.getHeight()]);
    let y = p.getHeight() - 70;
    p.drawText(w.clean(`Anlage zur Investitionsanforderung ${data.number}`), { x: 70, y, size: 13, font: bold, color: INK });
    y -= 28;
    const aw = new Writer(p, font, bold);
    for (const o of w.overflow) {
      p.drawText(w.clean(o.label), { x: 70, y, size: 10, font: bold, color: INK });
      y -= 6;
      const h = Math.min(y - 70, 330);
      aw.block([70, y - h, 455, h], o.text, o.label);
      y -= h + 20;
    }
  }

  doc.setTitle(`Investitionsanforderung ${data.number}`);
  doc.setSubject(data.investment.title);
  doc.setProducer("InvestPortal");
  return doc.save();
}

export const aghTemplate: PdfTemplate = {
  id: "agh",
  name: "AGH-Investitionsanforderung (Original-Formular)",
  render,
};
