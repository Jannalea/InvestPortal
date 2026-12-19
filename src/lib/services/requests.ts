import "server-only";
import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { parseCostSplit, splitToJson, type CostSplit } from "@/lib/costs";
import type { InvestmentType, RequestStatus, Urgency } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth/session";
import { actionDeniedReason, canDeleteDocument, canEditDraft, canEditTechnikData, canUploadDocument, canViewRequest, canComment, type Actor } from "@/lib/permissions";
import { resolveTransition, ACTIONS, type WorkflowAction } from "@/lib/workflow/transitions";
import { SENT_TO_PURCHASING_STATUSES, STATUS_LABELS } from "@/lib/workflow/status";
import { effectiveRoles, hasRole } from "@/lib/roles";
import { approvalReadinessIssues, formatRequestNumber, minimumInvestmentIssue, offerBasisPrice } from "@/lib/rules";
import { formatEuro, toNumber } from "@/lib/format";
import { renderInvestmentPdf } from "@/lib/pdf";
import type { PdfAttachment } from "@/lib/pdf/types";
import { storeFile, validateUpload, readStoredFile, deleteStoredFile, ALLOWED_MIME_TYPES } from "@/lib/storage";
import { toEml } from "@/lib/mail/eml";
import { loadSignature } from "./signature";
import { requestInclude, type FullRequest } from "./queries";
import { snapshotHash, toPdfData, totalOf, preferredSupplier } from "./snapshot";
import { NotFoundError, ServiceError } from "./errors";
import type { AnlieferstelleArt, DocumentKind, Fachbereich, PruefAbteilung, Serviceleistung } from "@/generated/prisma/enums";

type Tx = Prisma.TransactionClient;

const actor = (u: SessionUser): Actor => ({ id: u.id, role: u.role, isAdmin: u.isAdmin, department: u.department });

// ---------------------------------------------------------------------------
// Laden
// ---------------------------------------------------------------------------

export async function getRequestForUser(id: string, user: SessionUser): Promise<FullRequest> {
  const req = await prisma.investmentRequest.findUnique({ where: { id }, include: requestInclude });
  if (!req || !canViewRequest(actor(user), req)) throw new NotFoundError();
  return req;
}

async function loadForUpdate(tx: Tx, id: string, user: SessionUser) {
  const req = await tx.investmentRequest.findUnique({ where: { id }, include: { applicant: { select: { department: true } } } });
  if (!req || !canViewRequest(actor(user), req)) throw new NotFoundError();
  return req;
}

// ---------------------------------------------------------------------------
// Hilfsfunktionen: Statuswechsel, Protokoll, Benachrichtigung
// ---------------------------------------------------------------------------

type RequestRow = Awaited<ReturnType<typeof loadForUpdate>>;

/**
 * Einziger Weg, den Status eines Antrags zu ändern.
 * Prüft Berechtigung + Zulässigkeit, schreibt die Statushistorie und
 * schützt per bedingtem Update gegen parallele Statuswechsel.
 */
async function transition(
  tx: Tx,
  req: RequestRow,
  action: WorkflowAction,
  user: SessionUser,
  opts: { comment?: string | null; data?: Prisma.InvestmentRequestUncheckedUpdateInput } = {},
): Promise<RequestStatus> {
  const denied = actionDeniedReason(action, actor(user), req);
  if (denied) throw new ServiceError(denied);
  let to: RequestStatus;
  try {
    to = resolveTransition(action, effectiveRoles(user), req.status, { statusBeforeQuestion: req.statusBeforeQuestion, statusBeforeHold: req.statusBeforeHold, reason: opts.comment });
  } catch (e) {
    throw new ServiceError((e as Error).message);
  }

  const result = await tx.investmentRequest.updateMany({
    where: { id: req.id, status: req.status, version: req.version },
    data: { ...(opts.data as Prisma.InvestmentRequestUncheckedUpdateManyInput), status: to, version: { increment: 1 } },
  });
  if (result.count !== 1) throw new ServiceError("Der Antrag wurde zwischenzeitlich von einer anderen Person geändert. Bitte lade die Seite neu.");

  if (to !== req.status || action === "SET_DELIVERY_DATE") {
    await tx.statusChange.create({
      data: { requestId: req.id, fromStatus: req.status, toStatus: to, userId: user.id, comment: opts.comment?.trim() || ACTIONS[action].label },
    });
  }
  req.status = to;
  req.version += 1;
  return to;
}

async function audit(tx: Tx, requestId: string | null, userId: string, action: string, details?: Prisma.InputJsonValue) {
  await tx.auditLog.create({ data: { requestId, userId, action, details } });
}

async function notify(tx: Tx, userIds: (string | null | undefined)[], requestId: string, title: string, body: string, exceptUserId?: string) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x && x !== exceptUserId))];
  if (ids.length === 0) return;
  await tx.notification.createMany({ data: ids.map((userId) => ({ userId, requestId, title, body })) });
}

async function technikUserIds(tx: Tx): Promise<string[]> {
  const users = await tx.user.findMany({ where: { role: "TECHNIK", active: true }, select: { id: true } });
  return users.map((u) => u.id);
}

async function roleUserIds(tx: Tx, role: "KLINIKMANAGEMENT" | "EINKAUF"): Promise<string[]> {
  const users = await tx.user.findMany({ where: { role, active: true }, select: { id: true } });
  return users.map((u) => u.id);
}

async function nextRequestNumber(tx: Tx): Promise<string> {
  const year = new Date().getFullYear();
  const counter = await tx.requestCounter.upsert({ where: { year }, create: { year, value: 1 }, update: { value: { increment: 1 } } });
  return formatRequestNumber(year, counter.value);
}

// ---------------------------------------------------------------------------
// Antragsteller
// ---------------------------------------------------------------------------

export interface ApplicantInput {
  title: string;
  department: string;
  description: string;
  justification: string;
  urgency: Urgency;
  category: Fachbereich;
  /** Geschätzter Nettopreis pro Stück */
  estimatedPrice: number | null;
  quantity?: number | null;
  desiredDeliveryDate: Date | null;
  /** Formularfelder aus Abschnitt a) – optional für Antragsteller */
  costCenter?: string | null;
  requesterPhone?: string | null;
}

export interface UploadInput {
  file: File;
  kind: DocumentKind;
}

async function persistUploads(tx: Tx, requestId: string, user: SessionUser, uploads: UploadInput[], internal: boolean) {
  const docs = [];
  for (const u of uploads) {
    const issue = validateUpload(u.file);
    if (issue) throw new ServiceError(`${u.file.name}: ${issue}`);
    const bytes = new Uint8Array(await u.file.arrayBuffer());
    const stored = await storeFile(bytes, { area: "uploads", extension: ALLOWED_MIME_TYPES[u.file.type] });
    const doc = await tx.document.create({
      data: { requestId, kind: u.kind, fileName: u.file.name.slice(0, 200), mimeType: u.file.type, size: stored.size, storageKey: stored.storageKey, sha256: stored.sha256, internal, uploadedById: user.id },
    });
    docs.push(doc);
  }
  return docs;
}

export async function createRequest(user: SessionUser, input: ApplicantInput, uploads: UploadInput[], submit: boolean) {
  for (const u of uploads) {
    const issue = validateUpload(u.file);
    if (issue) throw new ServiceError(`${u.file.name}: ${issue}`);
  }
  return prisma.$transaction(async (tx) => {
    const number = await nextRequestNumber(tx);
    const created = await tx.investmentRequest.create({
      data: {
        number,
        status: "ENTWURF",
        applicantId: user.id,
        ...input,
        requesterName: user.name,
        requesterPhone: input.requesterPhone ?? user.phone,
      },
      include: { applicant: { select: { department: true } } },
    });
    await tx.statusChange.create({ data: { requestId: created.id, fromStatus: null, toStatus: "ENTWURF", userId: user.id, comment: "Antrag angelegt" } });
    await persistUploads(tx, created.id, user, uploads, false);
    await audit(tx, created.id, user.id, "ANTRAG_ANGELEGT", { number });
    if (submit) await submitInTx(tx, created, user);
    return created;
  });
}

async function submitInTx(tx: Tx, req: RequestRow, user: SessionUser) {
  if (![req.title, req.department, req.justification].every((v) => v?.trim())) {
    throw new ServiceError("Bitte fülle vor dem Einreichen alle Pflichtfelder aus (Geräteart, Abteilung, Begründung, Dringlichkeit).");
  }
  // Unter 1.000 € ist keine Investition möglich – Bestellung über Servity. Der Preis ist für Antragsteller optional (seit 18.12.2026).
  const price = toNumber(req.estimatedPrice);
  if (price !== null) {
    const minIssue = minimumInvestmentIssue(price);
    if (minIssue) throw new ServiceError(minIssue);
  }
  const now = new Date();
  await transition(tx, req, "SUBMIT", user, { data: { submittedAt: now, requestDate: now } });
  await notify(tx, await technikUserIds(tx), req.id, `Neuer Investitionswunsch ${req.number}`, `${req.title} (${req.department}) wurde eingereicht.`, user.id);
}

export async function updateDraft(id: string, user: SessionUser, input: ApplicantInput, uploads: UploadInput[], submit: boolean) {
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (!canEditDraft(actor(user), req)) throw new ServiceError("Nur eigene Entwürfe können bearbeitet werden.");
    await tx.investmentRequest.update({ where: { id }, data: { ...input, version: { increment: 1 } } });
    Object.assign(req, input);
    req.version += 1;
    await persistUploads(tx, id, user, uploads, false);
    await audit(tx, id, user.id, "ENTWURF_GEAENDERT");
    if (submit) await submitInTx(tx, req, user);
  });
}

export async function submitDraft(id: string, user: SessionUser) {
  return prisma.$transaction(async (tx) => submitInTx(tx, await loadForUpdate(tx, id, user), user));
}

// ---------------------------------------------------------------------------
// Dokumente & Kommunikation
// ---------------------------------------------------------------------------

export async function uploadDocuments(id: string, user: SessionUser, uploads: UploadInput[]) {
  if (uploads.length === 0) throw new ServiceError("Bitte wähle mindestens eine Datei aus.");
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (!canUploadDocument(actor(user), req)) throw new ServiceError("Du darfst zu diesem Antrag keine Dokumente hochladen.");
    const internal = user.id !== req.applicantId; // Dokumente der Technik / Medizintechnik / IT sind intern
    const docs = await persistUploads(tx, id, user, uploads, internal);
    await audit(tx, id, user.id, "DOKUMENT_HOCHGELADEN", { files: docs.map((d) => d.fileName) });
    if (user.id === req.applicantId) await notify(tx, [req.assigneeId], id, `Neues Dokument zu ${req.number}`, `${user.name} hat ${docs.length} Dokument(e) hochgeladen.`);
  });
}

export async function deleteDocument(id: string, user: SessionUser, documentId: string) {
  const storageKey = await prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    const doc = await tx.document.findFirst({ where: { id: documentId, requestId: id }, include: { offer: { select: { id: true } }, approval: { select: { id: true } } } });
    if (!doc) throw new NotFoundError();
    if (!canDeleteDocument(actor(user), req, { uploadedById: doc.uploadedById, kind: doc.kind, linked: Boolean(doc.offer || doc.approval) })) {
      throw new ServiceError(doc.offer ? "Dieses Dokument gehört zu einem Angebot und wird mit dem Angebot entfernt." : "Du darfst dieses Dokument nicht löschen.");
    }
    await tx.document.delete({ where: { id: doc.id } });
    await audit(tx, id, user.id, "DOKUMENT_GELOESCHT", { file: doc.fileName, sha256: doc.sha256 });
    return doc.storageKey;
  });
  // Datei erst nach erfolgreicher Transaktion entfernen
  await deleteStoredFile(storageKey).catch((e) => console.error("Datei konnte nicht entfernt werden", e));
}

export async function addComment(id: string, user: SessionUser, body: string, internal: boolean) {
  const text = body.trim();
  if (!text) throw new ServiceError("Bitte gib eine Nachricht ein.");
  if (text.length > 5000) throw new ServiceError("Die Nachricht ist zu lang (max. 5.000 Zeichen).");
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (!canComment(actor(user), req, internal)) throw new ServiceError("Du darfst hier keine Nachricht verfassen.");

    // Antwort des Antragstellers auf offene Rückfrage → Status automatisch zurücksetzen
    if (req.status === "RUECKFRAGE_OFFEN" && user.id === req.applicantId && !internal) {
      await tx.comment.create({ data: { requestId: id, authorId: user.id, body: text } });
      await tx.comment.updateMany({ where: { requestId: id, isQuestion: true, answeredAt: null }, data: { answeredAt: new Date() } });
      await transition(tx, req, "ANSWER_QUESTION", user, { comment: "Rückfrage beantwortet", data: { statusBeforeQuestion: null } });
      await notify(tx, [req.assigneeId], id, `Rückfrage beantwortet: ${req.number}`, text.slice(0, 200));
      return;
    }

    await tx.comment.create({ data: { requestId: id, authorId: user.id, body: text, internal } });
    if (user.id === req.applicantId) {
      await notify(tx, [req.assigneeId], id, `Neue Nachricht zu ${req.number}`, text.slice(0, 200));
    } else if (!internal) {
      await notify(tx, [req.applicantId], id, `Neue Nachricht zu deinem Antrag ${req.number}`, text.slice(0, 200), user.id);
    } else {
      await notify(tx, [req.assigneeId], id, `Interner Kommentar zu ${req.number}`, text.slice(0, 200), user.id);
    }
  });
}

// ---------------------------------------------------------------------------
// Technik
// ---------------------------------------------------------------------------

export async function takeOver(id: string, user: SessionUser) {
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    const previous = req.assigneeId;
    // Bei offener Rückfrage bleibt der Status erhalten, nur der Bearbeiter wechselt
    if (req.status === "RUECKFRAGE_OFFEN" || req.status === "ANGEBOTSEINHOLUNG" || req.status === "UEBERARBEITUNG_ERFORDERLICH") {
      const denied = actionDeniedReason("TAKE_OVER", actor(user), req);
      if (denied) throw new ServiceError(denied);
      await tx.investmentRequest.update({ where: { id }, data: { assigneeId: user.id, version: { increment: 1 } } });
    } else {
      await transition(tx, req, "TAKE_OVER", user, { data: { assigneeId: user.id }, comment: `Übernommen durch ${user.name}` });
    }
    await audit(tx, id, user.id, "BEARBEITER_GEAENDERT", { from: previous, to: user.id });
    await notify(tx, [previous, req.applicantId], id, `Antrag ${req.number} übernommen`, `${user.name} (Technik / Medizintechnik / IT) bearbeitet den Antrag.`, user.id);
  });
}

export async function assignTo(id: string, user: SessionUser, assigneeId: string) {
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    const target = await tx.user.findUnique({ where: { id: assigneeId } });
    if (!target || !target.active || !hasRole(target, "TECHNIK")) throw new ServiceError("Der gewählte Bearbeiter gehört nicht zur Technik / Medizintechnik / IT.");
    const denied = actionDeniedReason("ASSIGN", actor(user), req);
    if (denied) throw new ServiceError(denied);
    if (req.status === "EINGEREICHT") {
      await transition(tx, req, "ASSIGN", user, { data: { assigneeId }, comment: `Zugewiesen an ${target.name}` });
    } else {
      await tx.investmentRequest.update({ where: { id }, data: { assigneeId, version: { increment: 1 } } });
    }
    await audit(tx, id, user.id, "BEARBEITER_GEAENDERT", { from: req.assigneeId, to: assigneeId });
    await notify(tx, [assigneeId], id, `Antrag ${req.number} wurde dir zugewiesen`, `${user.name} hat dir „${req.title}“ zugewiesen.`, user.id);
  });
}

export async function askQuestion(id: string, user: SessionUser, question: string) {
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    const before = req.status;
    await transition(tx, req, "ASK_QUESTION", user, { comment: question, data: { statusBeforeQuestion: before } });
    await tx.comment.create({ data: { requestId: id, authorId: user.id, body: question.trim(), isQuestion: true } });
    await notify(tx, [req.applicantId], id, `Rückfrage zu deinem Antrag ${req.number}`, question.trim().slice(0, 200));
  });
}

export async function simpleTechnikAction(id: string, user: SessionUser, action: "START_OFFERS" | "CLOSE") {
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    await transition(tx, req, action, user);
    if (action === "CLOSE") await notify(tx, [req.applicantId], id, `Antrag ${req.number} abgeschlossen`, "Der Vorgang wurde abgeschlossen.");
  });
}

export interface TechnikDataInput {
  version: number;
  title: string;
  department: string;
  description: string;
  justification: string;
  clinic: string;
  costCenter: string | null;
  requesterName: string | null;
  requesterPhone: string | null;
  requestDate: Date | null;
  internalOrderNumber: string | null;
  category: Fachbereich;
  investmentType: InvestmentType | null;
  location: string | null;
  deliveryPoint: string | null;
  fundingOwn: boolean;
  fundingFlatRate: boolean;
  fundingIndividual: boolean;
  pspElement: string | null;
  /** Projekt (Bezeichnung) zum PSP-Element – optional */
  pspProject?: string | null;
  investPlanNumber: string | null;
  costInvestment: number | null;
  costExternalIt: number | null;
  costPlanning: number | null;
  costProcurement: number | null;
  itConnectionRequired: boolean;
  imageTransferRequired: boolean;
  coordinationRequired: boolean;
  coordinationNote: string | null;
  manufacturer: string | null;
  fewerOffersReason: string | null;
  recommendation: string | null;
  /** Geschätzter Nettopreis pro Stück und Stückzahl (Mindestgrenze 1.000 € netto/ST) – optional */
  estimatedPrice?: number | null;
  quantity?: number | null;
  // Formular „Bedarfsmeldung / Investitionsanforderung“
  replacedDeviceNumber: string | null;
  itTicketNumber: string | null;
  reprocessingCoordinationRequired: boolean;
  mpeCoordinationRequired: boolean;
  costSplit: CostSplit | null;
  costInternalProject: number | null;
  costInternalIt: number | null;
  costInternalPlanning: number | null;
  deviceSelectionSite: string | null;
  deviceSelectionCentral: string | null;
  // Felder des früheren AGH-Formulars – optional, werden nur geändert, wenn übergeben
  checkingDepartment?: PruefAbteilung | null;
  checkingDepartmentOther?: string | null;
  investPlanSum?: number | null;
  sharepointId?: string | null;
  serviceBy?: Serviceleistung | null;
  deliveryPointType?: AnlieferstelleArt | null;
  ledgerAccount?: string | null;
  roiCalculated?: boolean | null;
  controllingEditor?: string | null;
}

const normalizeSplit = (v: unknown) => {
  const split = parseCostSplit(v);
  return split ? JSON.stringify(splitToJson(split)) : null;
};

const normalize = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object" && "toString" in (v as object)) return Number((v as { toString(): string }).toString());
  return v;
};

export async function updateTechnikData(id: string, user: SessionUser, input: TechnikDataInput) {
  if (!input.title.trim() || !input.department.trim()) throw new ServiceError("Bezeichnung und Abteilung sind Pflichtfelder.");
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (!canEditTechnikData(actor(user), req)) throw new ServiceError("Nur der verantwortliche Bearbeiter kann die Antragsdaten in diesem Status ändern.");
    const { version, ...data } = input;
    if (version !== req.version) throw new ServiceError("Der Antrag wurde zwischenzeitlich geändert. Bitte lade die Seite neu – deine Eingaben wurden nicht gespeichert.");

    // Feldgenaue Änderungsprotokollierung
    const changes: { field: string; from: unknown; to: unknown }[] = [];
    for (const [k, v] of Object.entries(data)) {
      const isSplit = k === "costSplit";
      const before = isSplit ? normalizeSplit((req as Record<string, unknown>)[k]) : normalize((req as Record<string, unknown>)[k]);
      const after = isSplit ? normalizeSplit(v) : normalize(v);
      if (JSON.stringify(before) !== JSON.stringify(after)) changes.push({ field: k, from: before, to: after });
    }
    if (changes.length === 0) return { changed: 0 };

    const res = await tx.investmentRequest.updateMany({ where: { id, version: req.version }, data: { ...data, costSplit: data.costSplit ? (splitToJson(data.costSplit) as unknown as Prisma.InputJsonValue) : Prisma.DbNull, version: { increment: 1 } } });
    if (res.count !== 1) throw new ServiceError("Der Antrag wurde zwischenzeitlich geändert. Bitte lade die Seite neu.");
    await audit(tx, id, user.id, "DATEN_GEAENDERT", { changes } as unknown as Prisma.InputJsonValue);
    return { changed: changes.length };
  });
}

async function requireEditable(tx: Tx, id: string, user: SessionUser) {
  const req = await loadForUpdate(tx, id, user);
  if (!canEditTechnikData(actor(user), req)) throw new ServiceError("Nur der verantwortliche Bearbeiter kann den Antrag in diesem Status ändern.");
  return req;
}

export async function addCostPosition(id: string, user: SessionUser, label: string, amount: number) {
  if (!label.trim()) throw new ServiceError("Bitte gib eine Bezeichnung an.");
  return prisma.$transaction(async (tx) => {
    await requireEditable(tx, id, user);
    const count = await tx.costPosition.count({ where: { requestId: id } });
    await tx.costPosition.create({ data: { requestId: id, label: label.trim(), amount, sortOrder: count } });
    await tx.investmentRequest.update({ where: { id }, data: { version: { increment: 1 } } });
    await audit(tx, id, user.id, "KOSTENPOSITION_HINZUGEFUEGT", { label, amount });
  });
}

export async function removeCostPosition(id: string, user: SessionUser, positionId: string) {
  return prisma.$transaction(async (tx) => {
    await requireEditable(tx, id, user);
    const pos = await tx.costPosition.findFirst({ where: { id: positionId, requestId: id } });
    if (!pos) throw new ServiceError("Kostenposition nicht gefunden.");
    await tx.costPosition.delete({ where: { id: positionId } });
    await tx.investmentRequest.update({ where: { id }, data: { version: { increment: 1 } } });
    await audit(tx, id, user.id, "KOSTENPOSITION_ENTFERNT", { label: pos.label, amount: Number(pos.amount) });
  });
}

export interface OfferInput {
  supplier: string;
  offerNumber: string | null;
  price: number;
  /** Preis brutto (true) oder netto (false/fehlt) */
  priceIsGross?: boolean;
  offerDate: Date | null;
  file: File | null;
}

export async function addOffer(id: string, user: SessionUser, input: OfferInput) {
  if (!input.supplier.trim()) throw new ServiceError("Bitte gib den Lieferanten an.");
  if (!(input.price > 0)) throw new ServiceError("Bitte gib einen gültigen Angebotspreis an.");
  return prisma.$transaction(async (tx) => {
    const req = await requireEditable(tx, id, user);
    let documentId: string | null = null;
    if (input.file && input.file.size > 0) {
      const [doc] = await persistUploads(tx, id, user, [{ file: input.file, kind: "ANGEBOT" }], true);
      documentId = doc.id;
    }
    const offer = await tx.offer.create({
      data: { requestId: id, supplier: input.supplier.trim(), offerNumber: input.offerNumber, price: input.price, priceIsGross: input.priceIsGross ?? false, offerDate: input.offerDate, documentId, createdById: user.id },
    });
    await tx.investmentRequest.update({ where: { id }, data: { version: { increment: 1 } } });
    await audit(tx, id, user.id, "ANGEBOT_HINZUGEFUEGT", { supplier: offer.supplier, price: input.price, preisbasis: input.priceIsGross ? "brutto" : "netto", offerNumber: input.offerNumber });
    // Fortschritt automatisch abbilden: erstes Angebot → Angebotseinholung
    if (req.status === "IN_BEARBEITUNG") {
      req.version += 1;
      await transition(tx, req, "START_OFFERS", user, { comment: "Angebotseinholung (erstes Angebot erfasst)" });
    }
  });
}

export async function removeOffer(id: string, user: SessionUser, offerId: string) {
  return prisma.$transaction(async (tx) => {
    await requireEditable(tx, id, user);
    const offer = await tx.offer.findFirst({ where: { id: offerId, requestId: id } });
    if (!offer) throw new ServiceError("Angebot nicht gefunden.");
    await tx.offer.delete({ where: { id: offerId } });
    await tx.investmentRequest.update({ where: { id }, data: { version: { increment: 1 } } });
    await audit(tx, id, user.id, "ANGEBOT_ENTFERNT", { supplier: offer.supplier, price: Number(offer.price) });
  });
}

/** Netto/Brutto eines erfassten Angebots ändern (nur verantwortlicher Bearbeiter, vor der Freigabe). */
export async function setOfferPriceBasis(id: string, user: SessionUser, offerId: string, gross: boolean) {
  return prisma.$transaction(async (tx) => {
    await requireEditable(tx, id, user);
    const offer = await tx.offer.findFirst({ where: { id: offerId, requestId: id } });
    if (!offer) throw new ServiceError("Angebot nicht gefunden.");
    if (offer.priceIsGross === gross) return;
    await tx.offer.update({ where: { id: offerId }, data: { priceIsGross: gross } });
    await tx.investmentRequest.update({ where: { id }, data: { version: { increment: 1 } } });
    await audit(tx, id, user.id, "ANGEBOT_PREISBASIS_GEAENDERT", { supplier: offer.supplier, alt: offer.priceIsGross ? "brutto" : "netto", neu: gross ? "brutto" : "netto" });
  });
}

/** Bevorzugtes Angebot wird ausschließlich manuell gewählt – nie automatisch das günstigste. */
export async function setPreferredOffer(id: string, user: SessionUser, offerId: string | null) {
  return prisma.$transaction(async (tx) => {
    await requireEditable(tx, id, user);
    if (offerId) {
      const offer = await tx.offer.findFirst({ where: { id: offerId, requestId: id } });
      if (!offer) throw new ServiceError("Angebot nicht gefunden.");
    }
    await tx.investmentRequest.update({ where: { id }, data: { preferredOfferId: offerId, version: { increment: 1 } } });
    await audit(tx, id, user.id, "BEVORZUGTES_ANGEBOT_GEWAEHLT", { offerId });
  });
}

export function readinessIssues(r: FullRequest): string[] {
  return approvalReadinessIssues({
    title: r.title,
    department: r.department,
    description: r.description,
    justification: r.justification,
    costCenter: r.costCenter,
    investmentType: r.investmentType,
    fundingOwn: r.fundingOwn,
    fundingFlatRate: r.fundingFlatRate,
    fundingIndividual: r.fundingIndividual,
    costInvestment: toNumber(r.costInvestment),
    costExternalIt: toNumber(r.costExternalIt),
    costPlanning: toNumber(r.costPlanning),
    costProcurement: toNumber(r.costProcurement),
    positions: r.costPositions.map((p) => ({ amount: toNumber(p.amount) })),
    offerCount: r.offers.length,
    offerNetPrice: offerBasisPrice(r.offers.map((o) => ({ id: o.id, price: toNumber(o.price), gross: o.priceIsGross })), r.preferredOfferId),
    fewerOffersReason: r.fewerOffersReason,
    preferredOfferId: r.preferredOfferId,
    recommendation: r.recommendation,
    replacedDeviceNumber: r.replacedDeviceNumber,
    netUnitPrice: toNumber(r.estimatedPrice),
  });
}

export async function submitForApproval(id: string, user: SessionUser, comment: string | null) {
  const full = await getRequestForUser(id, user);
  const issues = readinessIssues(full);
  if (issues.length) throw new ServiceError(`Der Antrag ist noch nicht vollständig: ${issues.join(" ")}`);
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (req.version !== full.version) throw new ServiceError("Der Antrag wurde zwischenzeitlich geändert. Bitte prüfe ihn erneut.");
    await transition(tx, req, "SUBMIT_FOR_APPROVAL", user, { comment: comment || "Zur Freigabe eingereicht" });
    await notify(tx, await roleUserIds(tx, "KLINIKMANAGEMENT"), id, `Freigabe erforderlich: ${req.number}`, `${req.title} – ${formatEuro(totalOf(full))}`);
    await audit(tx, id, user.id, "ZUR_FREIGABE_EINGEREICHT", { dataHash: snapshotHash(full) });
  });
}

// ---------------------------------------------------------------------------
// Klinikmanagement
// ---------------------------------------------------------------------------

/** Kontierung, die die Klinikleitung unmittelbar vor der Freigabe noch anpassen darf. */
export interface ApprovalAccounting {
  costCenter: string | null;
  pspElement: string | null;
  pspProject: string | null;
}

export async function approve(id: string, user: SessionUser, expectedVersion: number, accounting?: ApprovalAccounting) {
  const loaded = await getRequestForUser(id, user);
  const denied = actionDeniedReason("APPROVE", actor(user), loaded);
  if (denied) throw new ServiceError(denied);
  if (loaded.version !== expectedVersion) throw new ServiceError("Der Antrag wurde nach dem Öffnen geändert. Bitte prüfe ihn erneut.");

  // Kostenstelle / PSP-Element: Änderungen der Klinikleitung fließen in Prüfsumme und finale PDF ein
  const accountingChanges = accounting
    ? (Object.keys(accounting) as (keyof ApprovalAccounting)[])
        .filter((k) => (loaded[k] ?? null) !== (accounting[k] ?? null))
        .map((k) => ({ field: k, from: loaded[k] ?? null, to: accounting[k] ?? null }))
    : [];
  const full = accountingChanges.length ? { ...loaded, ...accounting } : loaded;

  const decidedAt = new Date();
  const dataHash = snapshotHash(full);
  const signature = await loadSignature(user.id);
  const mark = {
    decision: "FREIGEGEBEN" as const, name: user.name, jobTitle: user.jobTitle, userId: user.id, email: user.email, decidedAt, dataHash, method: "FREIGABEVERMERK",
    signatureImage: signature ? { bytes: signature.bytes, mimeType: signature.mimeType } : null,
  };

  // Finale PDF wird VOR der Transaktion erzeugt, damit Freigabe und Dokument gemeinsam gespeichert werden
  const pdfBytes = await renderInvestmentPdf({ ...toPdfData(full, mark, "FREIGEGEBEN"), attachments: await offerAttachments(full) }, "final");
  const stored = await storeFile(pdfBytes, { area: "pdf", extension: ".pdf" });

  await prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (req.version !== expectedVersion) throw new ServiceError("Der Antrag wurde nach dem Öffnen geändert. Bitte prüfe ihn erneut.");
    if (accountingChanges.length) {
      await tx.investmentRequest.update({ where: { id }, data: Object.fromEntries(accountingChanges.map((c) => [c.field, c.to])) });
      await audit(tx, id, user.id, "DATEN_GEAENDERT", { changes: accountingChanges, hinweis: "bei der Freigabe durch die Klinikleitung" } as unknown as Prisma.InputJsonValue);
    }
    const doc = await tx.document.create({
      data: { requestId: id, kind: "ANTRAG_FINAL", fileName: `Investitionsantrag_${full.number}_freigegeben.pdf`, mimeType: "application/pdf", size: stored.size, storageKey: stored.storageKey, sha256: stored.sha256, internal: false, uploadedById: user.id },
    });
    await tx.approval.create({
      data: { requestId: id, decision: "FREIGEGEBEN", userId: user.id, userName: user.name, userEmail: user.email, userJobTitle: user.jobTitle, decidedAt, dataHash, pdfDocumentId: doc.id, signatureImageSha256: signature?.sha256 ?? null },
    });
    await transition(tx, req, "APPROVE", user, { comment: "Freigegeben", data: { lockedAt: decidedAt } });
    await audit(tx, id, user.id, "FREIGEGEBEN", { dataHash, pdfSha256: stored.sha256 });
    await notify(tx, [req.applicantId], id, `Dein Antrag ${req.number} wurde freigegeben`, "Die Bestellung wird nun durch den Einkauf vorbereitet.");
    await notify(tx, [req.assigneeId], id, `Antrag ${req.number} freigegeben`, "Bitte übermittle den Antrag an den Einkauf.", user.id);
    await notify(tx, await roleUserIds(tx, "EINKAUF"), id, `Freigegebene Investition ${req.number}`, `${req.title} – ${formatEuro(totalOf(full))}`);
  });
}

export async function decide(id: string, user: SessionUser, decision: "RETURN_FOR_REVISION" | "REJECT", reason: string) {
  if (!reason.trim()) throw new ServiceError("Bitte gib eine Begründung an.");
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    await transition(tx, req, decision, user, { comment: reason.trim() });
    await tx.approval.create({
      data: { requestId: id, decision: decision === "REJECT" ? "ABGELEHNT" : "ZURUECKGEGEBEN", userId: user.id, userName: user.name, userEmail: user.email, userJobTitle: user.jobTitle, reason: reason.trim() },
    });
    await audit(tx, id, user.id, decision === "REJECT" ? "ABGELEHNT" : "ZUR_UEBERARBEITUNG_ZURUECKGEGEBEN", { reason: reason.trim() });
    if (decision === "RETURN_FOR_REVISION") {
      await notify(tx, [req.assigneeId], id, `Überarbeitung erforderlich: ${req.number}`, reason.trim().slice(0, 300));
    } else {
      // Begründung als für den Antragsteller sichtbare Nachricht dokumentieren
      await tx.comment.create({ data: { requestId: id, authorId: user.id, body: `Der Antrag wurde abgelehnt. Begründung: ${reason.trim()}` } });
      await notify(tx, [req.applicantId], id, `Dein Antrag ${req.number} wurde abgelehnt`, reason.trim().slice(0, 300));
      await notify(tx, [req.assigneeId], id, `Antrag ${req.number} abgelehnt`, reason.trim().slice(0, 300));
    }
  });
}

/**
 * Zurückstellen durch das Klinikmanagement – ausdrücklich keine Ablehnung.
 * Der Antrag verlässt die aktive Bearbeitung der Technik, bleibt dokumentiert
 * und kann jederzeit wieder aktiviert werden. Begründung optional.
 */
export async function deferRequest(id: string, user: SessionUser, reason: string | null) {
  const note = reason?.trim() || null;
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    const before = req.status;
    await transition(tx, req, "DEFER", user, { comment: note ? `Zurückgestellt durch Klinikmanagement: ${note}` : "Zurückgestellt durch Klinikmanagement", data: { statusBeforeHold: before } });
    await audit(tx, id, user.id, "ZURUECKGESTELLT", { from: before, reason: note });
    await tx.comment.create({ data: { requestId: id, authorId: user.id, body: `Der Antrag wurde von der Klinikleitung vorerst zurückgestellt. Das ist keine Ablehnung – der Antrag bleibt dokumentiert und kann jederzeit wieder aufgenommen werden.${note ? `\nBegründung: ${note}` : ""}` } });
    const technik = req.assigneeId ? [req.assigneeId] : await technikUserIds(tx);
    await notify(tx, technik, id, `Antrag ${req.number} zurückgestellt`, `${user.name} hat „${req.title}“ zurückgestellt. Bitte nicht weiterbearbeiten.${note ? ` Begründung: ${note.slice(0, 200)}` : ""}`, user.id);
    await notify(tx, [req.applicantId], id, `Dein Antrag ${req.number} wurde zurückgestellt`, "Der Antrag wird vorerst nicht weiterbearbeitet. Das ist keine Ablehnung.", user.id);
  });
}

/** Zurückgestellten Antrag wieder aufnehmen – zurück in den Status vor dem Zurückstellen. */
export async function reactivateRequest(id: string, user: SessionUser, note: string | null) {
  const text = note?.trim() || null;
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    const to = await transition(tx, req, "REACTIVATE", user, { comment: text ? `Wieder aktiviert: ${text}` : "Wieder aktiviert durch Klinikmanagement", data: { statusBeforeHold: null } });
    await audit(tx, id, user.id, "WIEDER_AKTIVIERT", { to, note: text });
    const technik = req.assigneeId ? [req.assigneeId] : await technikUserIds(tx);
    await notify(tx, technik, id, `Antrag ${req.number} wieder aktiviert`, `${user.name} hat „${req.title}“ wieder aufgenommen (Status: ${STATUS_LABELS[to]}).`, user.id);
    await notify(tx, [req.applicantId], id, `Dein Antrag ${req.number} wird weiterbearbeitet`, "Die Klinikleitung hat den Antrag wieder aufgenommen.", user.id);
  });
}

/** Prüft, ob der aktuelle Datenstand dem freigegebenen entspricht. */
export function integrityStatus(r: FullRequest): { approved: boolean; intact: boolean; approvalHash: string | null } {
  const approval = [...r.approvals].reverse().find((a) => a.decision === "FREIGEGEBEN");
  if (!approval?.dataHash) return { approved: false, intact: true, approvalHash: null };
  return { approved: true, intact: snapshotHash(r) === approval.dataHash, approvalHash: approval.dataHash };
}

// ---------------------------------------------------------------------------
// Einkauf
// ---------------------------------------------------------------------------

/** Empfänger der Beauftragung (Einkauf). Über EINKAUF_EMAIL änderbar. */
export function purchasingAddress(): string {
  return process.env.EINKAUF_EMAIL || "Investitionen.AEV@Asklepios.com";
}

/**
 * E-Mail an den Einkauf. Wird in Outlook geöffnet und von der Person selbst versendet –
 * das Portal versendet nichts. Der Betreff enthält die eindeutige Antragsnummer und das Investitionsgut.
 */
export function purchasingMail(r: Pick<FullRequest, "number" | "title" | "department">) {
  return {
    to: purchasingAddress(),
    subject: `Investitionsantrag ${r.number} – ${r.title} (${r.department})`,
    body: "Hallo Zusammen,\n\nbitte beauftragen Sie den angehängten Investitionsantrag.\n",
  };
}

/** Darf die E-Mail an den Einkauf öffnen (Klinikleitung oder Technik / Medizintechnik / IT, nach Freigabe). */
export function canPreparePurchasingMail(user: SessionUser, r: Pick<FullRequest, "status">): boolean {
  return hasRole(user, "TECHNIK", "KLINIKMANAGEMENT") && (r.status === "FREIGEGEBEN" || SENT_TO_PURCHASING_STATUSES.includes(r.status));
}

/** .eml-Datei mit freigegebenem PDF als Anhang – öffnet in Outlook als versandfertiger Entwurf. */
export async function purchasingEml(id: string, user: SessionUser): Promise<{ eml: string; fileName: string }> {
  const r = await getRequestForUser(id, user);
  if (!canPreparePurchasingMail(user, r)) throw new ServiceError("Die E-Mail an den Einkauf ist erst nach der Freigabe verfügbar.");
  const approval = [...r.approvals].reverse().find((a) => a.decision === "FREIGEGEBEN");
  const pdf = approval?.pdfDocumentId ? r.documents.find((d) => d.id === approval.pdfDocumentId) : null;
  if (!pdf) throw new ServiceError("Es liegt kein freigegebener Investitionsantrag (PDF) vor.");
  const bytes = await readStoredFile(pdf.storageKey);
  const eml = toEml({ ...purchasingMail(r), attachments: [{ fileName: pdf.fileName, mimeType: "application/pdf", bytes: new Uint8Array(bytes) }] });
  return { eml, fileName: `${r.number} an Einkauf.eml` };
}

/**
 * Status „An Einkauf übermittelt“ setzen. Wird beim Öffnen der E-Mail an den Einkauf ausgelöst;
 * der Versand selbst erfolgt durch die Person in Outlook. Mehrfaches Öffnen ändert nichts mehr.
 */
export async function markSentToPurchasing(id: string, user: SessionUser) {
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (SENT_TO_PURCHASING_STATUSES.includes(req.status)) return { changed: false };
    await transition(tx, req, "SEND_TO_PURCHASING", user, { comment: `E-Mail an ${purchasingAddress()} in Outlook geöffnet – Versand durch ${user.name}` });
    await audit(tx, id, user.id, "AN_EINKAUF_UEBERMITTELT", { to: purchasingAddress() });
    await notify(tx, [req.applicantId, req.assigneeId], id, `Antrag ${req.number} an Einkauf übermittelt`, "Der freigegebene Antrag wurde an den Einkauf zur Beauftragung übermittelt.", user.id);
    return { changed: true };
  });
}

export interface OrderInput {
  orderNumber: string;
  orderDate: Date | null;
  expectedDeliveryDate: Date | null;
}

export async function confirmOrder(id: string, user: SessionUser, input: OrderInput) {
  if (!input.orderNumber.trim()) throw new ServiceError("Bitte gib die Bestellnummer an.");
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    const byTechnik = user.role !== "EINKAUF";
    await transition(tx, req, "CONFIRM_ORDER", user, {
      comment: `Bestellnummer ${input.orderNumber.trim()}${byTechnik ? " (erfasst durch Technik / Medizintechnik / IT i. V. Einkauf)" : ""}`,
      data: { orderNumber: input.orderNumber.trim(), orderDate: input.orderDate ?? new Date(), orderRecordedByTechnik: byTechnik },
    });
    await audit(tx, id, user.id, "BESTELLUNG_BESTAETIGT", { orderNumber: input.orderNumber, byTechnik });
    if (input.expectedDeliveryDate) {
      await transition(tx, req, "SET_DELIVERY_DATE", user, { comment: `Voraussichtlicher Liefertermin erfasst`, data: { expectedDeliveryDate: input.expectedDeliveryDate } });
    }
    await notify(tx, [req.applicantId, req.assigneeId], id, `Investition ${req.number} wurde bestellt`, input.expectedDeliveryDate ? "Ein voraussichtlicher Liefertermin liegt vor." : "Der Liefertermin folgt.", user.id);
  });
}

export async function setDeliveryDate(id: string, user: SessionUser, date: Date) {
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    await transition(tx, req, "SET_DELIVERY_DATE", user, { comment: "Liefertermin aktualisiert", data: { expectedDeliveryDate: date } });
    await audit(tx, id, user.id, "LIEFERTERMIN_GESETZT", { date: date.toISOString().slice(0, 10) });
    await notify(tx, [req.applicantId], id, `Liefertermin für ${req.number}`, `Voraussichtliche Lieferung: ${new Intl.DateTimeFormat("de-DE").format(date)}`, user.id);
  });
}

export async function confirmDelivery(id: string, user: SessionUser, date: Date | null) {
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    await transition(tx, req, "CONFIRM_DELIVERY", user, { comment: "Lieferung bestätigt", data: { deliveredAt: date ?? new Date() } });
    await audit(tx, id, user.id, "LIEFERUNG_BESTAETIGT");
    await notify(tx, [req.applicantId, req.assigneeId], id, `Investition ${req.number} wurde geliefert`, "Die Lieferung wurde bestätigt.", user.id);
  });
}

/** Das bevorzugte Angebot wird an die PDF angehängt („Investantrag und Angebot in einem“). */
async function offerAttachments(r: FullRequest): Promise<PdfAttachment[]> {
  const offer = r.offers.find((o) => o.id === r.preferredOfferId);
  const doc = offer?.document;
  if (!offer || !doc) return [];
  try {
    const bytes = await readStoredFile(doc.storageKey);
    return [{ label: `Angebot ${offer.supplier}${offer.offerNumber ? ` Nr. ${offer.offerNumber}` : ""}`, fileName: doc.fileName, mimeType: doc.mimeType, bytes: new Uint8Array(bytes) }];
  } catch {
    return [{ label: `Angebot ${offer.supplier}`, fileName: doc.fileName, mimeType: "application/octet-stream", bytes: new Uint8Array() }];
  }
}

export async function draftPdf(id: string, user: SessionUser): Promise<{ bytes: Uint8Array; fileName: string }> {
  const r = await getRequestForUser(id, user);
  if (!hasRole(user, "TECHNIK", "KLINIKMANAGEMENT")) throw new NotFoundError();
  return { bytes: await renderInvestmentPdf({ ...toPdfData(r, null), attachments: await offerAttachments(r) }, "preview"), fileName: `Investitionsantrag_${r.number}_Vorschau.pdf` };
}

export { STATUS_LABELS };
