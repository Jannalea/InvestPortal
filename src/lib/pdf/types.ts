/**
 * Datenvertrag zwischen Datenbank und PDF-Vorlage.
 * Vorlagen erhalten ausschließlich diese Struktur – nie direkt Datenbankobjekte.
 * So kann später eine Vorlage nach dem offiziellen Asklepios-Formular ergänzt werden,
 * ohne die Datenhaltung zu ändern.
 */
export interface InvestmentPdfData {
  number: string;
  statusLabel: string;
  organisation: string;
  general: {
    clinic: string;
    department: string;
    costCenter: string | null;
    requesterName: string;
    requesterEmail: string;
    requesterPhone: string | null;
    requestDate: Date | null;
    submittedAt: Date | null;
    internalOrderNumber: string | null;
    assigneeName: string | null;
  };
  investment: {
    title: string;
    description: string;
    justification: string;
    typeLabel: string | null;
    urgencyLabel: string;
    /** Fachbereich: Medizintechnik, Betriebstechnik oder IT */
    categoryLabel: string;
    location: string | null;
    deliveryPoint: string | null;
    manufacturer: string | null;
  };
  financing: {
    own: boolean;
    flatRate: boolean;
    individual: boolean;
    pspElement: string | null;
    investPlanNumber: string | null;
  };
  costs: { label: string; amount: number | null }[];
  total: number;
  offers: { supplier: string; offerNumber: string | null; price: number; offerDate: Date | null; preferred: boolean }[];
  fewerOffersReason: string | null;
  supplier: string | null;
  technical: {
    itConnectionRequired: boolean;
    imageTransferRequired: boolean;
    coordinationRequired: boolean;
    coordinationNote: string | null;
    recommendation: string | null;
  };
  approval: ApprovalMark | null;
  generatedAt: Date;
}

export interface ApprovalMark {
  decision: "FREIGEGEBEN";
  name: string;
  jobTitle: string | null;
  userId: string;
  email: string;
  decidedAt: Date;
  dataHash: string;
  method: string;
}

export type PdfVariant = "preview" | "final";

export interface PdfTemplate {
  id: string;
  name: string;
  render(data: InvestmentPdfData, variant: PdfVariant): Promise<Uint8Array>;
}
