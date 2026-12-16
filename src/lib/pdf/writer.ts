/** Gemeinsame Schreibhilfen für PDF-Vorlagen (Zeichenbereinigung für Standardschriften, Umbruch, Kürzung). */
import { rgb, type Color, type PDFFont, type PDFPage } from "pdf-lib";

const GREY = rgb(0.4, 0.4, 0.4);

export class Writer {
  private encodable = new Map<string, boolean>();
  overflow: { label: string; text: string }[] = [];
  constructor(protected page: PDFPage, protected font: PDFFont, protected bold: PDFFont, protected color: Color = rgb(0, 0, 0)) {}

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
    this.page.drawText(t, { x: x + 2, y: y + 3, size: s, font: this.font, color: this.color });
  }

  wrap(text: string, size: number, width: number): string[] {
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
  block(rect: readonly number[], value: string, label: string, startSize = 9) {
    const text = this.clean(value, true);
    if (!text) return;
    const [x, y, w, h] = rect;
    let size = startSize;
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
      this.page.drawText(l, { x: x + 2, y: ty, size, font: this.font, color: this.color });
      ty -= lh;
    }
  }

  check(pos: readonly number[] | undefined) {
    if (!pos) return;
    const [x, y] = pos;
    this.page.drawText("X", { x: x + 0.9, y: y + 0.7, size: 8, font: this.bold, color: this.color });
  }

  small(text: string, x: number, y: number, size = 6.5) {
    this.page.drawText(this.clean(text), { x, y, size, font: this.font, color: GREY });
  }
}

