"use server";

import { COST_ROWS, deriveFromSplit, emptySplit, type CostSplit } from "@/lib/costs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, type SessionUser } from "@/lib/auth/session";
import { hasRole } from "@/lib/roles";
import { departmentFromForm } from "@/lib/services/departments";
import { ServiceError } from "@/lib/services/errors";
import * as svc from "@/lib/services/requests";
import { minimumInvestmentIssue } from "@/lib/rules";
import { costCenterLabel } from "@/config/costCenters";
import { CATEGORY_LABELS, INVESTMENT_TYPE_LABELS, parseDateInput, parseMoney } from "@/lib/format";
import type { ActionResult } from "@/lib/action-result";
import type { DocumentKind, Fachbereich, InvestmentType, Urgency } from "@/generated/prisma/enums";

/** Stückzahl: leer → 1, sonst ganze Zahl ≥ 1 */
const parseQuantity = (v: FormDataEntryValue | null): number => {
  const s = String(v ?? "").trim();
  if (!s) return 1;
  const n = Number(s);
  if (!Number.isInteger(n) || n < 1 || n > 100000) throw new ServiceError("Bitte gib eine gültige Stückzahl an (ganze Zahl ab 1).");
  return n;
};
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;
const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";
/** Wert nur übernehmen, wenn er ein gültiger Schlüssel der Auswahlliste ist. */
const oneOf = <K extends string>(fd: FormData, k: string, labels: Record<K, string>): K | null => {
  const v = str(fd, k);
  return v in labels ? (v as K) : null;
};

async function run(fn: () => Promise<unknown>, successMessage?: string, path?: string): Promise<ActionResult> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof ServiceError) return { ok: false, error: e.message };
    if (e instanceof Error && /Ungültig/.test(e.message)) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Es ist ein unerwarteter Fehler aufgetreten. Bitte versuche es erneut." };
  }
  if (path) revalidatePath(path);
  revalidatePath("/", "layout");
  return { ok: true, message: successMessage };
}

function files(fd: FormData, field: string, kind: DocumentKind): svc.UploadInput[] {
  return fd
    .getAll(field)
    .filter((f): f is File => typeof f === "object" && f !== null && "size" in f && (f as File).size > 0)
    .map((file) => ({ file, kind }));
}

/**
 * Fachabteilung im Antrag: Antragsteller erhalten automatisch die Fachabteilung aus ihrem Konto;
 * Technik / Medizintechnik / IT, Klinikleitung und Administration wählen aus der Liste.
 */
function requestDepartment(fd: FormData, user: SessionUser, keep?: string | null): string {
  const staff = hasRole(user, "TECHNIK", "KLINIKMANAGEMENT");
  if (!staff && user.department) return user.department;
  const d = departmentFromForm(fd.get("department"), keep);
  if (d === false) throw new ServiceError("Bitte wähle die (Fach-)Abteilung aus der Liste.");
  return d ?? "";
}

/** Kostenstelle nur aus der Liste (Nummer); ein unveränderter bisheriger Wert bleibt zulässig. */
function costCenterFrom(fd: FormData, keep?: string | null): string | null {
  const v = opt(fd, "costCenter");
  if (!v || costCenterLabel(v) || v === keep) return v;
  throw new ServiceError("Bitte wähle die Kostenstelle aus der Liste.");
}

function applicantInput(fd: FormData, user: SessionUser, draft = false, keepDepartment?: string | null, keepCostCenter?: string | null): svc.ApplicantInput {
  const urgency = (str(fd, "urgency") || (draft ? "MITTEL" : "")) as Urgency;
  const categoryRaw = str(fd, "category");
  const categoryValid = categoryRaw in CATEGORY_LABELS;
  const category = (categoryValid ? categoryRaw : "MEDIZINTECHNIK") as Fachbereich;
  const input = {
    title: str(fd, "title"),
    department: requestDepartment(fd, user, keepDepartment),
    description: str(fd, "description"),
    justification: str(fd, "justification"),
    costCenter: costCenterFrom(fd, keepCostCenter),
    requesterPhone: opt(fd, "requesterPhone"),
    urgency,
    category,
    estimatedPrice: parseMoney(fd.get("estimatedPrice")),
    quantity: parseQuantity(fd.get("quantity")),
    desiredDeliveryDate: parseDateInput(fd.get("desiredDeliveryDate")),
  };
  if (draft) {
    if (!input.title) throw new ServiceError("Bitte gib mindestens eine Bezeichnung an, um einen Entwurf zu speichern.");
    return input;
  }
  const missing = [
    !categoryValid && "Fachbereich (Medizintechnik, Betriebstechnik oder IT)",
    !input.title && "Geräteart",
    !input.department && "(Fach-)Abteilung",
    !input.justification && "Begründung",
    !["NIEDRIG", "MITTEL", "HOCH", "KRITISCH"].includes(urgency) && "Dringlichkeit",
  ].filter(Boolean);
  if (missing.length) throw new ServiceError(`Bitte fülle alle Pflichtfelder aus: ${missing.join(", ")}.`);
  if (input.title.length > 200) throw new ServiceError("Die Bezeichnung ist zu lang (max. 200 Zeichen).");
  // Preis ist optional; wenn angegeben, gilt die Mindestgrenze (Servity-Hinweis)
  const minIssue = input.estimatedPrice !== null ? minimumInvestmentIssue(input.estimatedPrice) : null;
  if (minIssue) throw new ServiceError(minIssue);
  return input;
}

function applicantUploads(fd: FormData) {
  return [...files(fd, "photos", "FOTO"), ...files(fd, "offers", "ANGEBOT"), ...files(fd, "documents", "SONSTIGES")];
}

// --- Antragsteller -----------------------------------------------------------

export async function createRequestAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const submit = fd.get("intent") !== "draft";
  let id = "";
  const res = await run(async () => {
    const created = await svc.createRequest(user, applicantInput(fd, user, !submit), applicantUploads(fd), submit);
    id = created.id;
  });
  if (!res?.ok) return res;
  redirect(`/antraege/${id}?${submit ? "eingereicht=1" : "entwurf=1"}`);
}

export async function updateDraftAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  const submit = fd.get("intent") !== "draft";
  const res = await run(async () => {
    const current = await svc.getRequestForUser(id, user);
    await svc.updateDraft(id, user, applicantInput(fd, user, !submit, current.department, current.costCenter), applicantUploads(fd), submit);
  });
  if (!res?.ok) return res;
  redirect(`/antraege/${id}?${submit ? "eingereicht=1" : "entwurf=1"}`);
}

export async function submitDraftAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.submitDraft(id, user), "Dein Antrag wurde eingereicht.", `/antraege/${id}`);
}

export async function uploadDocumentsAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  const kind = (str(fd, "kind") || "SONSTIGES") as DocumentKind;
  return run(() => svc.uploadDocuments(id, user, files(fd, "files", kind === "ANTRAG_FINAL" ? "SONSTIGES" : kind)), "Dokument(e) hochgeladen.", `/antraege/${id}`);
}

export async function addCommentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.addComment(id, user, str(fd, "body"), bool(fd, "internal")), undefined, `/antraege/${id}`);
}

// --- Technik -----------------------------------------------------------------

export async function takeOverAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.takeOver(id, user), "Du bist jetzt verantwortlicher Bearbeiter.", `/antraege/${id}`);
}

export async function assignAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.assignTo(id, user, str(fd, "assigneeId")), "Bearbeiter wurde zugewiesen.", `/antraege/${id}`);
}

export async function askQuestionAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.askQuestion(id, user, str(fd, "reason")), "Rückfrage wurde an den Antragsteller gesendet.", `/antraege/${id}`);
}

export async function startOffersAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.simpleTechnikAction(id, user, "START_OFFERS"), "Status: Angebotseinholung.", `/antraege/${id}`);
}

export async function closeAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.simpleTechnikAction(id, user, "CLOSE"), "Vorgang abgeschlossen.", `/antraege/${id}`);
}

export async function updateTechnikDataAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  let changed = 0;
  const res = await run(async () => {
    const investmentType = oneOf(fd, "investmentType", INVESTMENT_TYPE_LABELS) as InvestmentType | null;
    const current = await svc.getRequestForUser(id, user);
    const cat = str(fd, "category");
    if (!(cat in CATEGORY_LABELS)) throw new ServiceError("Bitte wähle einen Fachbereich (Medizintechnik, Betriebstechnik oder IT).");
    // Kostenmatrix des Formulars: Zeilen × Finanzierungsarten; Zeilensummen und Finanzierungsarten werden abgeleitet
    const split = emptySplit();
    for (const { key } of COST_ROWS) split[key] = [0, 1, 2].map((c) => parseMoney(fd.get(`cost_${key}_${c}`))) as CostSplit[typeof key];
    const splitUsed = COST_ROWS.some(({ key }) => split[key].some((v) => v !== null));
    const r = await svc.updateTechnikData(id, user, {
      category: cat as Fachbereich,
      version: Number(fd.get("version")),
      title: str(fd, "title"),
      department: requestDepartment(fd, user, current.department),
      description: fd.has("description") ? str(fd, "description") : current.description,
      justification: str(fd, "justification"),
      clinic: str(fd, "clinic") || "Asklepios Klinik Barmbek",
      costCenter: costCenterFrom(fd, current.costCenter),
      requesterName: opt(fd, "requesterName"),
      requesterPhone: opt(fd, "requesterPhone"),
      requestDate: parseDateInput(fd.get("requestDate")),
      internalOrderNumber: opt(fd, "internalOrderNumber"),
      investmentType,
      location: opt(fd, "location"),
      deliveryPoint: opt(fd, "deliveryPoint"),
      ...deriveFromSplit(split),
      costSplit: splitUsed ? split : null,
      pspElement: opt(fd, "pspElement"),
      pspProject: opt(fd, "pspProject"),
      investPlanNumber: opt(fd, "investPlanNumber"),
      costInternalProject: parseMoney(fd.get("costInternalProject")),
      costInternalIt: parseMoney(fd.get("costInternalIt")),
      costInternalPlanning: parseMoney(fd.get("costInternalPlanning")),
      itConnectionRequired: fd.get("itConnectionRequired") === "ja",
      itTicketNumber: opt(fd, "itTicketNumber"),
      imageTransferRequired: fd.get("imageTransferRequired") === "ja",
      reprocessingCoordinationRequired: fd.get("reprocessingCoordinationRequired") === "ja",
      mpeCoordinationRequired: fd.get("mpeCoordinationRequired") === "ja",
      replacedDeviceNumber: investmentType === "ERSATZBESCHAFFUNG" ? opt(fd, "replacedDeviceNumber") : null,
      deviceSelectionSite: opt(fd, "deviceSelectionSite"),
      deviceSelectionCentral: opt(fd, "deviceSelectionCentral"),
      // nicht mehr Teil des Formulars – bestehende Werte bleiben erhalten
      coordinationRequired: current.coordinationRequired,
      coordinationNote: current.coordinationNote,
      manufacturer: opt(fd, "manufacturer"),
      fewerOffersReason: opt(fd, "fewerOffersReason"),
      recommendation: opt(fd, "recommendation"),
      estimatedPrice: parseMoney(fd.get("estimatedPrice")),
      quantity: parseQuantity(fd.get("quantity")),
    });
    changed = r.changed;
  }, undefined, `/antraege/${id}`);
  if (res?.ok) return { ok: true, message: changed ? `${changed} Angabe(n) gespeichert und im Verlauf dokumentiert.` : "Keine Änderungen." };
  return res;
}

export async function addCostPositionAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(async () => {
    const amount = parseMoney(fd.get("amount"));
    if (amount === null) throw new ServiceError("Bitte gib einen Betrag an.");
    await svc.addCostPosition(id, user, str(fd, "label"), amount);
  }, "Kostenposition hinzugefügt.", `/antraege/${id}`);
}

export async function removeCostPositionAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.removeCostPosition(id, user, str(fd, "positionId")), undefined, `/antraege/${id}`);
}

export async function addOfferAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(async () => {
    const file = fd.get("file");
    await svc.addOffer(id, user, {
      supplier: str(fd, "supplier"),
      offerNumber: opt(fd, "offerNumber"),
      price: parseMoney(fd.get("price")) ?? 0,
      priceIsGross: fd.get("priceBasis") === "brutto",
      offerDate: parseDateInput(fd.get("offerDate")),
      file: file instanceof File && file.size > 0 ? file : null,
    });
  }, "Angebot gespeichert.", `/antraege/${id}`);
}

export async function removeOfferAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.removeOffer(id, user, str(fd, "offerId")), undefined, `/antraege/${id}`);
}

export async function setOfferPriceBasisAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.setOfferPriceBasis(id, user, str(fd, "offerId"), fd.get("priceBasis") === "brutto"), undefined, `/antraege/${id}`);
}

export async function setPreferredOfferAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.setPreferredOffer(id, user, opt(fd, "offerId")), undefined, `/antraege/${id}`);
}

export async function submitForApprovalAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.submitForApproval(id, user, opt(fd, "reason")), "Der Antrag wurde zur Freigabe eingereicht.", `/antraege/${id}`);
}

// --- Klinikmanagement --------------------------------------------------------

export async function approveAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(async () => {
    // Kostenstelle und PSP-Element können im Freigabedialog noch angepasst werden
    let accounting: svc.ApprovalAccounting | undefined;
    if (fd.has("costCenter")) {
      const current = await svc.getRequestForUser(id, user);
      accounting = { costCenter: costCenterFrom(fd, current.costCenter), pspElement: opt(fd, "pspElement"), pspProject: opt(fd, "pspProject") };
    }
    await svc.approve(id, user, Number(fd.get("version")), accounting);
  }, "Der Antrag wurde freigegeben. Die finale PDF wurde erstellt.", `/antraege/${id}`);
}

export async function returnAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.decide(id, user, "RETURN_FOR_REVISION", str(fd, "reason")), "Der Antrag wurde zur Überarbeitung zurückgegeben.", `/antraege/${id}`);
}

export async function rejectAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.decide(id, user, "REJECT", str(fd, "reason")), "Der Antrag wurde abgelehnt.", `/antraege/${id}`);
}

export async function deferAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.deferRequest(id, user, opt(fd, "reason")), "Der Antrag wurde zurückgestellt. Technik / Medizintechnik / IT und Antragsteller wurden informiert.", `/antraege/${id}`);
}

export async function reactivateAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.reactivateRequest(id, user, opt(fd, "reason")), "Der Antrag wurde wieder aktiviert.", `/antraege/${id}`);
}

export async function deleteDocumentAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.deleteDocument(id, user, str(fd, "documentId")), "Das Dokument wurde gelöscht.", `/antraege/${id}`);
}

// --- Einkauf -----------------------------------------------------------------

export async function sendToPurchasingAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const user = await requireUser();
  const id = str(fd, "requestId");
  return run(() => svc.markSentToPurchasing(id, user), "Status „An Einkauf übermittelt“ gesetzt. Bitte die geöffnete E-Mail in Outlook prüfen und selbst versenden.", `/antraege/${id}`);
}
