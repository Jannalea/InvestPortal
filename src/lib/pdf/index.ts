import type { InvestmentPdfData, PdfTemplate, PdfVariant } from "./types";
import { standardTemplate } from "./templates/standard";

/** Registrierte Vorlagen. Neue Vorlage (z. B. "asklepios-formular") hier ergänzen und per PDF_TEMPLATE wählen. */
const templates: Record<string, PdfTemplate> = {
  [standardTemplate.id]: standardTemplate,
};

export function getTemplate(id = process.env.PDF_TEMPLATE ?? "standard"): PdfTemplate {
  return templates[id] ?? standardTemplate;
}

export function renderInvestmentPdf(data: InvestmentPdfData, variant: PdfVariant): Promise<Uint8Array> {
  return getTemplate().render(data, variant);
}

export type { InvestmentPdfData, PdfVariant } from "./types";
