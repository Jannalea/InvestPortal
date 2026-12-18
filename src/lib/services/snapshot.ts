import "server-only";
import { toNumber } from "@/lib/format";
import { calculateTotal } from "@/lib/rules";
import { hashSnapshot } from "@/lib/hash";
import { STATUS_LABELS } from "@/lib/workflow/status";
import { CATEGORY_LABELS, INVESTMENT_TYPE_LABELS, URGENCY_LABELS } from "@/lib/format";
import type { ApprovalMark, InvestmentPdfData } from "@/lib/pdf/types";
import type { FullRequest } from "./queries";
import { brand } from "@/config/brand";
import { COST_ROWS, INTERNAL_COST_ROWS, effectiveSplit, parseCostSplit, splitToJson } from "@/lib/costs";

type SnapshotSource = Pick<
  FullRequest,
  | "number" | "title" | "department" | "description" | "justification" | "urgency" | "clinic" | "costCenter" | "requesterName"
  | "requesterPhone" | "requestDate" | "internalOrderNumber" | "investmentType" | "location" | "deliveryPoint" | "fundingOwn"
  | "fundingFlatRate" | "fundingIndividual" | "pspElement" | "pspProject" | "investPlanNumber" | "costInvestment" | "costExternalIt"
  | "costPlanning" | "costProcurement" | "itConnectionRequired" | "imageTransferRequired" | "coordinationRequired"
  | "coordinationNote" | "manufacturer" | "preferredOfferId" | "fewerOffersReason" | "recommendation" | "applicantId"
  | "checkingDepartment" | "checkingDepartmentOther" | "investPlanSum" | "sharepointId" | "serviceBy" | "deliveryPointType"
  | "ledgerAccount" | "roiCalculated" | "controllingEditor" | "replacedDeviceNumber" | "itTicketNumber"
  | "reprocessingCoordinationRequired" | "mpeCoordinationRequired" | "costSplit" | "costInternalProject" | "costInternalIt"
  | "costInternalPlanning" | "deviceSelectionSite" | "deviceSelectionCentral" | "estimatedPrice" | "quantity"
> & {
  costPositions: { label: string; amount: unknown }[];
  offers: { id: string; supplier: string; offerNumber: string | null; price: unknown; priceIsGross?: boolean; offerDate: Date | null; documentId: string | null }[];
};

const n = (v: unknown) => toNumber(v as never);

/** Fachlich relevanter Datenstand, der bei der Freigabe "eingefroren" wird. */
export function buildSnapshot(r: SnapshotSource) {
  // Felder des AGH-Formulars (seit 17.12.2026). Nur aufnehmen, wenn belegt – so bleiben die Prüfsummen
  // früher freigegebener Anträge gültig.
  const agh = {
    checkingDepartment: r.checkingDepartment, checkingDepartmentOther: r.checkingDepartmentOther, investPlanSum: n(r.investPlanSum),
    sharepointId: r.sharepointId, serviceBy: r.serviceBy, deliveryPointType: r.deliveryPointType,
    ledgerAccount: r.ledgerAccount, roiCalculated: r.roiCalculated, controllingEditor: r.controllingEditor,
  };
  const aghUsed = Object.values(agh).some((v) => v !== null && v !== undefined);
  // Felder des Formulars „Bedarfsmeldung / Investitionsanforderung“ (seit 16.12.2026) – ebenfalls nur, wenn belegt.
  const split = parseCostSplit(r.costSplit);
  const form = {
    replacedDeviceNumber: r.replacedDeviceNumber, itTicketNumber: r.itTicketNumber,
    reprocessingCoordinationRequired: r.reprocessingCoordinationRequired || null, mpeCoordinationRequired: r.mpeCoordinationRequired || null,
    costSplit: split ? splitToJson(split) : null, costInternal: [n(r.costInternalProject), n(r.costInternalIt), n(r.costInternalPlanning)].some((v) => v !== null) ? [n(r.costInternalProject), n(r.costInternalIt), n(r.costInternalPlanning)] : null,
    deviceSelectionSite: r.deviceSelectionSite, deviceSelectionCentral: r.deviceSelectionCentral,
  };
  const formUsed = Object.values(form).some((v) => v !== null && v !== undefined);
  return {
    ...(aghUsed ? { agh } : {}),
    ...(formUsed ? { bedarfsmeldung: form } : {}),
    // Nettopreis pro Stück und Stückzahl (seit 16.12.2026) – nur bei Anträgen mit Stückzahl, damit ältere Prüfsummen gültig bleiben
    ...(r.quantity !== null && r.quantity !== undefined ? { unit: { netUnitPrice: n(r.estimatedPrice), quantity: r.quantity } } : {}),
    number: r.number,
    applicantId: r.applicantId,
    title: r.title,
    department: r.department,
    description: r.description,
    justification: r.justification,
    urgency: r.urgency,
    clinic: r.clinic,
    costCenter: r.costCenter,
    requesterName: r.requesterName,
    requesterPhone: r.requesterPhone,
    requestDate: r.requestDate,
    internalOrderNumber: r.internalOrderNumber,
    investmentType: r.investmentType,
    location: r.location,
    deliveryPoint: r.deliveryPoint,
    funding: [r.fundingOwn, r.fundingFlatRate, r.fundingIndividual],
    pspElement: r.pspElement,
    // Projekt zum PSP-Element (seit 18.12.2026) – nur wenn belegt, damit ältere Prüfsummen gültig bleiben
    ...(r.pspProject ? { pspProject: r.pspProject } : {}),
    investPlanNumber: r.investPlanNumber,
    costs: [n(r.costInvestment), n(r.costExternalIt), n(r.costPlanning), n(r.costProcurement)],
    costPositions: r.costPositions.map((p) => ({ label: p.label, amount: n(p.amount) })),
    technical: [r.itConnectionRequired, r.imageTransferRequired, r.coordinationRequired, r.coordinationNote, r.manufacturer],
    offers: r.offers.map((o) => ({ id: o.id, supplier: o.supplier, offerNumber: o.offerNumber, price: n(o.price), ...(o.priceIsGross === false ? { priceBasis: "netto" } : {}) /* Altangebote (brutto) ohne Feld, damit frühere Prüfsummen gültig bleiben */, offerDate: o.offerDate, documentId: o.documentId })),
    preferredOfferId: r.preferredOfferId,
    fewerOffersReason: r.fewerOffersReason,
    recommendation: r.recommendation,
  };
}

export function snapshotHash(r: SnapshotSource): string {
  return hashSnapshot(buildSnapshot(r));
}

export function totalOf(r: Pick<FullRequest, "costInvestment" | "costExternalIt" | "costPlanning" | "costProcurement"> & { costPositions: { amount: unknown }[] }): number {
  return calculateTotal({
    costInvestment: n(r.costInvestment),
    costExternalIt: n(r.costExternalIt),
    costPlanning: n(r.costPlanning),
    costProcurement: n(r.costProcurement),
    positions: r.costPositions.map((p) => ({ amount: n(p.amount) })),
  });
}

export function preferredSupplier(r: Pick<FullRequest, "preferredOfferId"> & { offers: { id: string; supplier: string }[] }): string | null {
  return r.offers.find((o) => o.id === r.preferredOfferId)?.supplier ?? null;
}

/** „Lieferant/Hersteller“: Lieferant aus dem bevorzugten Angebot, Hersteller nur ergänzt, wenn abweichend. */
export function supplierAndManufacturer(supplier: string | null, manufacturer: string | null): string | null {
  const s = supplier?.trim() || null;
  const m = manufacturer?.trim() || null;
  if (s && m && s.toLowerCase() !== m.toLowerCase()) return `${s} / ${m}`;
  return s ?? m;
}

export function toPdfData(r: FullRequest, approval: ApprovalMark | null, statusOverride?: FullRequest["status"]): InvestmentPdfData {
  const preferredOffer = r.offers.find((o) => o.id === r.preferredOfferId) ?? null;
  return {
    number: r.number,
    statusLabel: STATUS_LABELS[statusOverride ?? r.status],
    organisation: brand.organisation,
    general: {
      clinic: r.clinic,
      department: r.department,
      costCenter: r.costCenter,
      requesterName: r.requesterName || r.applicant.name,
      requesterEmail: r.applicant.email,
      requesterPhone: r.requesterPhone || r.applicant.phone,
      requestDate: r.requestDate,
      submittedAt: r.submittedAt,
      internalOrderNumber: r.internalOrderNumber,
      assigneeName: r.assignee?.name ?? null,
    },
    investment: {
      title: r.title,
      description: r.description,
      justification: r.justification,
      typeLabel: r.investmentType ? INVESTMENT_TYPE_LABELS[r.investmentType] : null,
      urgencyLabel: URGENCY_LABELS[r.urgency],
      categoryLabel: CATEGORY_LABELS[r.category],
      location: r.location,
      deliveryPoint: r.deliveryPoint,
      manufacturer: r.manufacturer,
    },
    financing: { own: r.fundingOwn, flatRate: r.fundingFlatRate, individual: r.fundingIndividual, pspElement: r.pspElement, investPlanNumber: r.investPlanNumber },
    costs: [
      { label: "Investitionsgut", amount: n(r.costInvestment) },
      { label: "Externe IT-Anbindung", amount: n(r.costExternalIt) },
      { label: "Externe Planungsleistung", amount: n(r.costPlanning) },
      { label: "Externe Vergabeleistung", amount: n(r.costProcurement) },
      ...r.costPositions.map((p) => ({ label: p.label, amount: n(p.amount) })),
    ],
    total: totalOf(r),
    offers: r.offers.map((o) => ({ supplier: o.supplier, offerNumber: o.offerNumber, price: n(o.price) ?? 0, offerDate: o.offerDate, preferred: o.id === r.preferredOfferId })),
    fewerOffersReason: r.fewerOffersReason,
    supplier: preferredSupplier(r),
    technical: {
      itConnectionRequired: r.itConnectionRequired,
      imageTransferRequired: r.imageTransferRequired,
      coordinationRequired: r.coordinationRequired,
      coordinationNote: r.coordinationNote,
      recommendation: r.recommendation,
    },
    agh: {
      clinic: r.clinic,
      department: r.department,
      costCenter: r.costCenter,
      requesterName: r.requesterName || r.applicant.name,
      phone: r.requesterPhone || r.applicant.phone,
      date: r.requestDate ?? r.submittedAt ?? r.createdAt,
      definition: r.description && !r.description.toLowerCase().startsWith(r.title.toLowerCase()) ? `${r.title}: ${r.description}` : r.description || r.title,
      justification: r.justification,
      checkingDepartment: r.checkingDepartment,
      checkingDepartmentOther: r.checkingDepartmentOther,
      investmentType: r.investmentType,
      investPlanNumber: r.investPlanNumber,
      investPlanSum: n(r.investPlanSum),
      supplier: preferredOffer?.supplier ?? null,
      offerNumber: preferredOffer?.offerNumber ?? null,
      offerSum: preferredOffer ? n(preferredOffer.price) : null,
      sharepointId: r.sharepointId,
      serviceBy: r.serviceBy,
      deliveryPointType: r.deliveryPointType,
      deliveryPointOther: r.deliveryPoint,
      pspElement: r.pspElement,
      ledgerAccount: r.ledgerAccount,
      roiCalculated: r.roiCalculated,
      controllingEditor: r.controllingEditor,
    },
    form: {
      contact: CATEGORY_LABELS[r.category],
      clinicSite: [r.clinic, r.department, r.location].filter(Boolean).join(", "),
      date: r.requestDate ?? r.submittedAt ?? r.createdAt,
      requester: r.requesterName || r.applicant.name,
      costCenter: r.costCenter,
      phone: r.requesterPhone || r.applicant.phone,
      pspElement: r.pspElement,
      cafmOrderNumber: r.internalOrderNumber,
      delivery: r.deliveryPoint,
      investPlanNumber: r.investPlanNumber,
      deviceType: r.title,
      supplierManufacturer: supplierAndManufacturer(preferredOffer?.supplier ?? null, r.manufacturer),
      justification: r.justification,
      investmentType: r.investmentType,
      replacedDeviceNumber: r.replacedDeviceNumber,
      itConnectionRequired: r.itConnectionRequired,
      itTicketNumber: r.itTicketNumber,
      imageTransferRequired: r.imageTransferRequired,
      reprocessingCoordinationRequired: r.reprocessingCoordinationRequired,
      mpeCoordinationRequired: r.mpeCoordinationRequired,
      offerNumber: preferredOffer?.offerNumber ?? null,
      costRows: (() => {
        const split = effectiveSplit(r.costSplit, {
          costInvestment: n(r.costInvestment), costExternalIt: n(r.costExternalIt), costPlanning: n(r.costPlanning), costProcurement: n(r.costProcurement),
          fundingOwn: r.fundingOwn, fundingFlatRate: r.fundingFlatRate, fundingIndividual: r.fundingIndividual,
        });
        return COST_ROWS.map(({ key, label }) => ({ label, values: split[key] }));
      })(),
      internalCosts: INTERNAL_COST_ROWS.map(({ key, label }) => ({ label, amount: n(r[key]) })),
      deviceSelectionSite: r.deviceSelectionSite,
      deviceSelectionCentral: r.deviceSelectionCentral,
    },
    approval,
    generatedAt: new Date(),
  };
}
