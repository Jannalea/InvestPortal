/**
 * Standardvorlage "Investitionsantrag" im Stil eines klassischen Klinikformulars.
 * Aufbau in Abschnitten; jeder Abschnitt ist eine eigene Funktion, damit die
 * Vorlage leicht an das offizielle Asklepios-Formular angepasst werden kann.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, degrees } from "pdf-lib";
import type { InvestmentPdfData, PdfTemplate, PdfVariant } from "../types";
import { getSignatureProvider } from "../signature";

const A4 = { w: 595.28, h: 841.89 };
const M = 48; // Rand
const PRIMARY = rgb(0.04, 0.18, 0.36);
const GREY = rgb(0.42, 0.45, 0.5);
const LINE = rgb(0.82, 0.85, 0.89);
const LIGHT = rgb(0.95, 0.96, 0.98);

const dateFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
const dtFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const d = (v: Date | null) => (v ? dateFmt.format(v) : "–");
const money = (v: number | null) => (v === null ? "–" : eur.format(v).replace(/ /g, " "));
const yn = (b: boolean) => (b ? "Ja" : "Nein");
const box = (b: boolean) => (b ? "[X]" : "[  ]");

class Layout {
  page!: PDFPage;
  y = 0;
  pages: PDFPage[] = [];
  private encodable = new Map<string, boolean>();

  constructor(
    private doc: PDFDocument,
    public font: PDFFont,
    public bold: PDFFont,
    private header: (l: Layout) => void,
  ) {
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([A4.w, A4.h]);
    this.pages.push(this.page);
    this.y = A4.h - M;
    this.header(this);
  }

  ensure(space: number) {
    if (this.y - space < M + 30) this.newPage();
  }

  /** Entfernt Zeichen, die die Standardschrift (WinAnsi) nicht darstellen kann. */
  clean(text: string): string {
    let out = "";
    for (const ch of text.replace(/\r/g, "").replace(/\t/g, "  ")) {
      if (ch === "\n") { out += ch; continue; }
      let ok = this.encodable.get(ch);
      if (ok === undefined) {
        try { this.font.encodeText(ch); ok = true; } catch { ok = false; }
        this.encodable.set(ch, ok);
      }
      out += ok ? ch : "?";
    }
    return out;
  }

  wrap(text: string, width: number, size: number, f: PDFFont = this.font): string[] {
    const lines: string[] = [];
    for (const para of this.clean(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const candidate = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(candidate, size) <= width) { line = candidate; continue; }
        if (line) lines.push(line);
        // sehr lange Wörter hart umbrechen
        let w = word;
        while (f.widthOfTextAtSize(w, size) > width) {
          let i = w.length;
          while (i > 1 && f.widthOfTextAtSize(w.slice(0, i), size) > width) i--;
          lines.push(w.slice(0, i));
          w = w.slice(i);
        }
        line = w;
      }
      lines.push(line);
    }
    return lines;
  }

  text(t: string, x: number, y: number, size = 9, f: PDFFont = this.font, color = rgb(0.1, 0.12, 0.15)) {
    this.page.drawText(this.clean(t), { x, y, size, font: f, color });
  }

  section(title: string) {
    this.ensure(44);
    this.y -= 24;
    this.page.drawRectangle({ x: M, y: this.y - 4, width: A4.w - 2 * M, height: 18, color: PRIMARY });
    this.text(title.toUpperCase(), M + 8, this.y + 1, 9, this.bold, rgb(1, 1, 1));
    this.y -= 10;
  }

  /** Zweispaltige Feldzeile: Bezeichnung | Wert */
  field(label: string, value: string | null | undefined, labelWidth = 150) {
    const width = A4.w - 2 * M - labelWidth - 16;
    const lines = this.wrap(value?.trim() ? value : "–", width, 9);
    const height = Math.max(lines.length * 12 + 6, 18);
    this.ensure(height);
    this.y -= height;
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 0.5, color: LINE });
    this.text(label, M + 8, this.y + height - 13, 8, this.bold, GREY);
    lines.forEach((ln, i) => this.text(ln, M + labelWidth, this.y + height - 13 - i * 12, 9));
  }

  table(headers: string[], widths: number[], rows: string[][], opts: { alignRight?: number[]; boldRows?: number[] } = {}) {
    const x0 = M;
    const drawRow = (cells: string[], isHeader: boolean, isBold: boolean) => {
      const h = 18;
      this.ensure(h);
      this.y -= h;
      if (isHeader) this.page.drawRectangle({ x: x0, y: this.y, width: A4.w - 2 * M, height: h, color: LIGHT });
      this.page.drawLine({ start: { x: x0, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 0.5, color: LINE });
      let x = x0;
      cells.forEach((c, i) => {
        const f = isHeader || isBold ? this.bold : this.font;
        const size = isHeader ? 8 : 9;
        let txt = this.clean(c);
        while (txt.length > 1 && f.widthOfTextAtSize(txt, size) > widths[i] - 10) txt = txt.slice(0, -2) + "…";
        const tw = f.widthOfTextAtSize(txt, size);
        const tx = opts.alignRight?.includes(i) ? x + widths[i] - 6 - tw : x + 6;
        this.text(txt, tx, this.y + 6, size, f, isHeader ? GREY : rgb(0.1, 0.12, 0.15));
        x += widths[i];
      });
    };
    drawRow(headers, true, false);
    rows.forEach((r, idx) => drawRow(r, false, opts.boldRows?.includes(idx) ?? false));
  }

  paragraph(t: string, size = 9) {
    const lines = this.wrap(t, A4.w - 2 * M - 16, size);
    for (const ln of lines) {
      this.ensure(13);
      this.y -= 13;
      this.text(ln, M + 8, this.y, size);
    }
  }
}

async function render(data: InvestmentPdfData, variant: PdfVariant): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Investitionsantrag ${data.number}`);
  doc.setAuthor(data.organisation);
  doc.setCreator("InvestPortal");
  doc.setProducer("InvestPortal (pdf-lib)");
  doc.setCreationDate(data.generatedAt);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const header = (l: Layout) => {
    // Platzhalter für das offizielle Logo (wird nicht nachgebildet)
    l.text(data.organisation, M, l.y - 10, 10, bold, PRIMARY);
    l.text("Investitionsantrag", M, l.y - 28, 16, bold, PRIMARY);
    const right = `Antragsnr. ${data.number}`;
    l.text(right, A4.w - M - bold.widthOfTextAtSize(right, 10), l.y - 10, 10, bold, PRIMARY);
    const st = `Status: ${data.statusLabel}`;
    l.text(st, A4.w - M - font.widthOfTextAtSize(l.clean(st), 8), l.y - 24, 8, font, GREY);
    l.page.drawLine({ start: { x: M, y: l.y - 40 }, end: { x: A4.w - M, y: l.y - 40 }, thickness: 1.5, color: PRIMARY });
    l.y -= 48;
    if (variant === "preview") {
      l.page.drawText("ENTWURF / VORSCHAU", { x: 120, y: 300, size: 54, font: bold, color: rgb(0.85, 0.87, 0.9), rotate: degrees(35), opacity: 0.45 });
    }
  };

  const l = new Layout(doc, font, bold, header);

  // 1. Allgemeine Angaben
  l.section("1. Allgemeine Angaben");
  l.field("Klinik", data.general.clinic);
  l.field("Abteilung / Station", data.general.department);
  l.field("Kostenstelle", data.general.costCenter);
  l.field("Anforderer", `${data.general.requesterName} (${data.general.requesterEmail})`);
  l.field("Telefon", data.general.requesterPhone);
  l.field("Datum der Anforderung", d(data.general.requestDate ?? data.general.submittedAt));
  l.field("Interne Auftragsnummer", data.general.internalOrderNumber);
  l.field("Bearbeiter Technik / Medizintechnik / IT", data.general.assigneeName);

  // 2. Investition
  l.section("2. Investitionsgegenstand");
  l.field("Fachbereich", data.investment.categoryLabel);
  l.field("Bezeichnung", data.investment.title);
  l.field("Beschreibung", data.investment.description);
  l.field("Begründung", data.investment.justification);
  l.field("Art der Investition", ["Ersatzbeschaffung", "Neuanschaffung", "Erweiterung"].map((t) => `${box(data.investment.typeLabel === t)} ${t}`).join("     "));
  l.field("Dringlichkeit", data.investment.urgencyLabel);
  l.field("Standort des Geräts", data.investment.location);
  l.field("Anlieferstelle", data.investment.deliveryPoint);
  l.field("Hersteller", data.investment.manufacturer);
  l.field("Lieferant", data.supplier);

  // 3. Finanzierung
  l.section("3. Finanzierung");
  l.field("Finanzierungsart", `${box(data.financing.own)} Eigenmittel     ${box(data.financing.flatRate)} Pauschale Fördermittel     ${box(data.financing.individual)} Einzelförderung`);
  l.field("PSP-Element", data.financing.pspElement);
  l.field("Investplan-Nummer", data.financing.investPlanNumber);

  // 4. Kosten
  l.section("4. Kostenübersicht");
  const cw = [A4.w - 2 * M - 140, 140];
  l.table(["Kostenposition", "Betrag (brutto)"], cw, [...data.costs.map((c) => [c.label, money(c.amount)]), ["Gesamtinvestitionssumme", money(data.total)]], { alignRight: [1], boldRows: [data.costs.length] });

  // 5. Angebote
  l.section("5. Angebotsvergleich");
  if (data.offers.length === 0) {
    l.paragraph("Keine Angebote erfasst.");
  } else {
    const ow = [40, 170, 105, 80, 104];
    l.table(
      ["Nr.", "Lieferant", "Angebotsnummer", "Datum", "Preis"],
      ow,
      data.offers.map((o, i) => [`${i + 1}${o.preferred ? " *" : ""}`, o.supplier, o.offerNumber ?? "–", d(o.offerDate), money(o.price)]),
      { alignRight: [4], boldRows: data.offers.map((o, i) => (o.preferred ? i : -1)).filter((i) => i >= 0) },
    );
    l.y -= 4;
    l.paragraph("* bevorzugtes Angebot laut Empfehlung der Technik / Medizintechnik / IT", 7.5);
  }
  if (data.fewerOffersReason) l.field("Begründung < 3 Angebote", data.fewerOffersReason);

  // 6. Technische Prüfung
  l.section("6. Technische Prüfung");
  l.field("IT-Anbindung erforderlich", yn(data.technical.itConnectionRequired));
  l.field("Bildübertragung erforderlich", yn(data.technical.imageTransferRequired));
  l.field("Abstimmung weitere Fachbereiche", data.technical.coordinationRequired ? `Ja${data.technical.coordinationNote ? ` – ${data.technical.coordinationNote}` : ""}` : "Nein");
  l.field("Fachliche Empfehlung", data.technical.recommendation);

  // 7. Freigabe
  l.section("7. Freigabe");
  const provider = getSignatureProvider();
  const lines = data.approval ? provider.visibleLines(data.approval) : ["Freigabe ausstehend.", "Die Freigabe erfolgt ausschließlich digital über das InvestPortal durch eine berechtigte Person", "der Geschäftsführenden Direktion oder des Klinikmanagements."];
  const boxH = lines.length * 13 + 34;
  l.ensure(boxH + 10);
  l.y -= boxH + 6;
  l.page.drawRectangle({ x: M, y: l.y, width: A4.w - 2 * M, height: boxH, borderColor: data.approval ? rgb(0.1, 0.5, 0.3) : LINE, borderWidth: 1, color: data.approval ? rgb(0.94, 0.98, 0.95) : undefined });
  lines.forEach((ln, i) => l.text(ln, M + 12, l.y + boxH - 18 - i * 13, i === 0 || i === 1 ? 10 : 8.5, i === 1 ? bold : font));
  if (data.approval) {
    l.text("Hinweis: Dieser Freigabevermerk ist keine qualifizierte elektronische Signatur.", M + 12, l.y + 8, 7.5, font, GREY);
  }

  // Fußzeile
  const total = l.pages.length;
  l.pages.forEach((p, i) => {
    const footer = `${data.organisation} · InvestPortal · erstellt am ${dtFmt.format(data.generatedAt).replace(",", "")} Uhr · Seite ${i + 1} von ${total}`;
    p.drawText(l.clean(footer), { x: M, y: 24, size: 7, font, color: GREY });
  });

  const bytes = await doc.save();
  return data.approval && variant === "final" ? provider.finalize(bytes, data.approval) : bytes;
}

export const standardTemplate: PdfTemplate = { id: "standard", name: "Standard-Investitionsantrag", render };
