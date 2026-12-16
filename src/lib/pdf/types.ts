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
  /** Felder des AGH-Formulars „Investitionsanforderung“ (Abschnitte a–d, frühere Vorlage) */
  agh: AghFormData;
  /** Felder des Formulars „Bedarfsmeldung / Investitionsanforderung“ (Standardvorlage) */
  form: BedarfsmeldungData;
  /** Anlagen, die hinter das Formular gehängt werden (z. B. das bevorzugte Angebot) */
  attachments?: PdfAttachment[];
  approval: ApprovalMark | null;
  generatedAt: Date;
}

export interface PdfAttachment {
  label: string;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

/** Formular „Bedarfsmeldung / Investitionsanforderung“ (Datenblatt KB Bau/Medizintechnik) */
export interface BedarfsmeldungData {
  /** Ansprechpartner: Fachbereich (Medizintechnik, Betriebstechnik oder IT) */
  contact: string;
  // Anfordernde Stelle / Standort des Gerätes
  clinicSite: string;
  date: Date | null;
  requester: string;
  costCenter: string | null;
  phone: string | null;
  pspElement: string | null;
  cafmOrderNumber: string | null;
  delivery: string | null;
  investPlanNumber: string | null;
  // Angefordertes Gerät
  deviceType: string;
  supplierManufacturer: string | null;
  justification: string;
  investmentType: "NEUANSCHAFFUNG" | "ERSATZBESCHAFFUNG" | "ERWEITERUNG" | null;
  replacedDeviceNumber: string | null;
  itConnectionRequired: boolean;
  itTicketNumber: string | null;
  imageTransferRequired: boolean;
  reprocessingCoordinationRequired: boolean;
  mpeCoordinationRequired: boolean;
  offerNumber: string | null;
  // Kosten
  costRows: { label: string; values: [number | null, number | null, number | null] }[];
  internalCosts: { label: string; amount: number | null }[];
  // Freigabe der Geräteauswahl
  deviceSelectionSite: string | null;
  deviceSelectionCentral: string | null;
}

export interface AghFormData {
  // a) Beschaffungsanfrage
  clinic: string;
  department: string;
  costCenter: string | null;
  requesterName: string;
  phone: string | null;
  date: Date | null;
  definition: string;
  justification: string;
  // b) Inhaltliche Prüfung
  checkingDepartment: "PFLEGEDIENSTLEITUNG" | "TECHNIK" | "MEDIZINTECHNIK" | "SONSTIGE" | null;
  checkingDepartmentOther: string | null;
  investmentType: "NEUANSCHAFFUNG" | "ERSATZBESCHAFFUNG" | "ERWEITERUNG" | null;
  investPlanNumber: string | null;
  investPlanSum: number | null;
  supplier: string | null;
  offerNumber: string | null;
  offerSum: number | null;
  sharepointId: string | null;
  serviceBy: "TECHNIK" | "MEDIZINTECHNIK" | "LIEFERANT" | null;
  deliveryPointType: "TECHNIK" | "MEDIZINTECHNIK" | "SONSTIGE" | null;
  deliveryPointOther: string | null;
  // c) Finanzielle Prüfung
  pspElement: string | null;
  ledgerAccount: string | null;
  roiCalculated: boolean | null;
  controllingEditor: string | null;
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
  /** Hinterlegtes Unterschriftsbild der freigebenden Person (PNG/JPG), falls vorhanden */
  signatureImage?: { bytes: Uint8Array; mimeType: string } | null;
}

export type PdfVariant = "preview" | "final";

export interface PdfTemplate {
  id: string;
  name: string;
  render(data: InvestmentPdfData, variant: PdfVariant): Promise<Uint8Array>;
}
