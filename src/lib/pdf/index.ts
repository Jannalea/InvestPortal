import type { InvestmentPdfData, PdfTemplate, PdfVariant } from "./types";
import { standardTemplate } from "./templates/standard";
import { aghTemplate } from "./templates/agh";

/** Registrierte Vorlagen; Auswahl über PDF_TEMPLATE. Standard ist das Original-Formular „AGH-Investitionsanforderung“. */
const templates: Record<string, PdfTemplate> = {
  [aghTemplate.id]: aghTemplate,
  [standardTemplate.id]: standardTemplate,
};

export function getTemplate(id = process.env.PDF_TEMPLATE ?? "agh"): PdfTemplate {
  return templates[id] ?? aghTemplate;
}

export function renderInvestmentPdf(data: InvestmentPdfData, variant: PdfVariant): Promise<Uint8Array> {
  return getTemplate().render(data, variant);
}

export type { InvestmentPdfData, PdfVariant } from "./types";
