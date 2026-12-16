import type { InvestmentPdfData, PdfTemplate, PdfVariant } from "./types";
import { standardTemplate } from "./templates/standard";
import { aghTemplate } from "./templates/agh";
import { bedarfsmeldungTemplate } from "./templates/bedarfsmeldung";
import { appendAttachments } from "./attachments";

/**
 * Registrierte Vorlagen; Auswahl über PDF_TEMPLATE.
 * Standard ist das Formular „Bedarfsmeldung / Investitionsanforderung“ (Datenblatt KB Bau/Medizintechnik).
 */
const templates: Record<string, PdfTemplate> = {
  [bedarfsmeldungTemplate.id]: bedarfsmeldungTemplate,
  [aghTemplate.id]: aghTemplate,
  [standardTemplate.id]: standardTemplate,
};

export function getTemplate(id = process.env.PDF_TEMPLATE ?? "bedarfsmeldung"): PdfTemplate {
  return templates[id] ?? bedarfsmeldungTemplate;
}

/** Formular erzeugen und Anlagen (bevorzugtes Angebot) anhängen – ein Dokument zur Unterschrift und zum Versand. */
export async function renderInvestmentPdf(data: InvestmentPdfData, variant: PdfVariant): Promise<Uint8Array> {
  const pdf = await getTemplate().render(data, variant);
  return appendAttachments(pdf, data.attachments ?? []);
}

export type { InvestmentPdfData, PdfVariant } from "./types";
