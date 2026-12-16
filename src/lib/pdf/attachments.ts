/**
 * Hängt Anlagen (z. B. das bevorzugte Angebot) an die erzeugte PDF an:
 * PDF-Dateien seitenweise, Bilder (PNG/JPG) auf eine eigene A4-Seite. Andere Formate (z. B. Word)
 * können nicht eingebettet werden – dafür wird eine Hinweisseite eingefügt.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { Writer } from "./writer";
import type { PdfAttachment } from "./types";

const A4: [number, number] = [595.28, 841.89];

async function notePage(doc: PDFDocument, a: PdfAttachment, reason: string) {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage(A4);
  const w = new Writer(page, font, bold);
  page.drawText(w.clean(`Anlage: ${a.label}`), { x: 60, y: A4[1] - 80, size: 13, font: bold, color: rgb(0, 0, 0) });
  w.block([60, A4[1] - 200, 475, 100], `Datei: ${a.fileName}\n${reason}`, "Hinweis", 10);
}

export async function appendAttachments(pdf: Uint8Array, attachments: PdfAttachment[]): Promise<Uint8Array> {
  if (!attachments.length) return pdf;
  const doc = await PDFDocument.load(pdf);
  for (const a of attachments) {
    try {
      if (a.mimeType === "application/pdf") {
        const src = await PDFDocument.load(a.bytes, { ignoreEncryption: true });
        const pages = await doc.copyPages(src, src.getPageIndices());
        pages.forEach((p) => doc.addPage(p));
      } else if (a.mimeType === "image/png" || a.mimeType === "image/jpeg") {
        const img = a.mimeType === "image/png" ? await doc.embedPng(a.bytes) : await doc.embedJpg(a.bytes);
        const page = doc.addPage(A4);
        const margin = 36;
        const scale = Math.min((A4[0] - 2 * margin) / img.width, (A4[1] - 2 * margin) / img.height, 1.5);
        const width = img.width * scale;
        const height = img.height * scale;
        page.drawImage(img, { x: (A4[0] - width) / 2, y: A4[1] - margin - height, width, height });
      } else {
        await notePage(doc, a, "Dieses Dateiformat kann nicht in die PDF übernommen werden. Das Dokument liegt im InvestPortal beim Antrag und muss gesondert beigefügt werden.");
      }
    } catch {
      await notePage(doc, a, "Die Datei konnte nicht in die PDF übernommen werden (z. B. beschädigt oder geschützt). Das Dokument liegt im InvestPortal beim Antrag und muss gesondert beigefügt werden.");
    }
  }
  return doc.save();
}
