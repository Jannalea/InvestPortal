import "server-only";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { InvestmentType, RequestStatus, Urgency } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth/session";
import { actionDeniedReason, canEditDraft, canEditTechnikData, canUploadDocument, canViewRequest, canComment, type Actor } from "@/lib/permissions";
import { resolveTransition, ACTIONS, type WorkflowAction } from "@/lib/workflow/transitions";
import { STATUS_LABELS } from "@/lib/workflow/status";
import { effectiveRoles, hasRole } from "@/lib/roles";
import { approvalReadinessIssues, formatRequestNumber } from "@/lib/rules";
import { formatEuro, toNumber } from "@/lib/format";
import { renderInvestmentPdf } from "@/lib/pdf";
import { storeFile, validateUpload, ALLOWED_MIME_TYPES } from "@/lib/storage";
import { sendEmail } from "@/lib/mail/mailer";
import { purchasingIdempotencyKey } from "@/lib/mail/routing";
import { requestInclude, type FullRequest } from "./queries";
import { snapshotHash, toPdfData, totalOf, preferredSupplier } from "./snapshot";
import { NotFoundError, ServiceError } from "./errors";
import type { DocumentKind, Fachbereich } from "@/generated/prisma/enums";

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
  if (result.count !== 1) throw new ServiceError("Der Antrag wurde zwischenzeitlich von einer anderen Person geändert. Bitte laden Sie die Seite neu.");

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
  estimatedPrice: number | null;
  desiredDeliveryDate: Date | null;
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
        requesterPhone: user.phone,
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
  if (![req.title, req.department, req.description, req.justification].every((v) => v?.trim())) {
    throw new ServiceError("Bitte füllen Sie vor dem Einreichen alle Pflichtfelder aus (Bezeichnung, Abteilung, Beschreibung, Begründung, Dringlichkeit).");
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
  if (uploads.length === 0) throw new ServiceError("Bitte wählen Sie mindestens eine Datei aus.");
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (!canUploadDocument(actor(user), req)) throw new ServiceError("Sie dürfen zu diesem Antrag keine Dokumente hochladen.");
    const internal = user.id !== req.applicantId; // Dokumente der Technik / Medizintechnik / IT sind intern
    const docs = await persistUploads(tx, id, user, uploads, internal);
    await audit(tx, id, user.id, "DOKUMENT_HOCHGELADEN", { files: docs.map((d) => d.fileName) });
    if (user.id === req.applicantId) await notify(tx, [req.assigneeId], id, `Neues Dokument zu ${req.number}`, `${user.name} hat ${docs.length} Dokument(e) hochgeladen.`);
  });
}

export async function addComment(id: string, user: SessionUser, body: string, internal: boolean) {
  const text = body.trim();
  if (!text) throw new ServiceError("Bitte geben Sie eine Nachricht ein.");
  if (text.length > 5000) throw new ServiceError("Die Nachricht ist zu lang (max. 5.000 Zeichen).");
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (!canComment(actor(user), req, internal)) throw new ServiceError("Sie dürfen hier keine Nachricht verfassen.");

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
      await notify(tx, [req.applicantId], id, `Neue Nachricht zu Ihrem Antrag ${req.number}`, text.slice(0, 200), user.id);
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
    await notify(tx, [assigneeId], id, `Antrag ${req.number} wurde Ihnen zugewiesen`, `${user.name} hat Ihnen „${req.title}“ zugewiesen.`, user.id);
  });
}

export async function askQuestion(id: string, user: SessionUser, question: string) {
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    const before = req.status;
    await transition(tx, req, "ASK_QUESTION", user, { comment: question, data: { statusBeforeQuestion: before } });
    await tx.comment.create({ data: { requestId: id, authorId: user.id, body: question.trim(), isQuestion: true } });
    await notify(tx, [req.applicantId], id, `Rückfrage zu Ihrem Antrag ${req.number}`, question.trim().slice(0, 200));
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
}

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
    if (version !== req.version) throw new ServiceError("Der Antrag wurde zwischenzeitlich geändert. Bitte laden Sie die Seite neu – Ihre Eingaben wurden nicht gespeichert.");

    // Feldgenaue Änderungsprotokollierung
    const changes: { field: string; from: unknown; to: unknown }[] = [];
    for (const [k, v] of Object.entries(data)) {
      const before = normalize((req as Record<string, unknown>)[k]);
      const after = normalize(v);
      if (JSON.stringify(before) !== JSON.stringify(after)) changes.push({ field: k, from: before, to: after });
    }
    if (changes.length === 0) return { changed: 0 };

    const res = await tx.investmentRequest.updateMany({ where: { id, version: req.version }, data: { ...data, version: { increment: 1 } } });
    if (res.count !== 1) throw new ServiceError("Der Antrag wurde zwischenzeitlich geändert. Bitte laden Sie die Seite neu.");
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
  if (!label.trim()) throw new ServiceError("Bitte geben Sie eine Bezeichnung an.");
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
  offerDate: Date | null;
  file: File | null;
}

export async function addOffer(id: string, user: SessionUser, input: OfferInput) {
  if (!input.supplier.trim()) throw new ServiceError("Bitte geben Sie den Lieferanten an.");
  if (!(input.price > 0)) throw new ServiceError("Bitte geben Sie einen gültigen Angebotspreis an.");
  return prisma.$transaction(async (tx) => {
    const req = await requireEditable(tx, id, user);
    let documentId: string | null = null;
    if (input.file && input.file.size > 0) {
      const [doc] = await persistUploads(tx, id, user, [{ file: input.file, kind: "ANGEBOT" }], true);
      documentId = doc.id;
    }
    const offer = await tx.offer.create({
      data: { requestId: id, supplier: input.supplier.trim(), offerNumber: input.offerNumber, price: input.price, offerDate: input.offerDate, documentId, createdById: user.id },
    });
    await tx.investmentRequest.update({ where: { id }, data: { version: { increment: 1 } } });
    await audit(tx, id, user.id, "ANGEBOT_HINZUGEFUEGT", { supplier: offer.supplier, price: input.price, offerNumber: input.offerNumber });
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
    fewerOffersReason: r.fewerOffersReason,
    preferredOfferId: r.preferredOfferId,
    recommendation: r.recommendation,
  });
}

export async function submitForApproval(id: string, user: SessionUser, comment: string | null) {
  const full = await getRequestForUser(id, user);
  const issues = readinessIssues(full);
  if (issues.length) throw new ServiceError(`Der Antrag ist noch nicht vollständig: ${issues.join(" ")}`);
  return prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (req.version !== full.version) throw new ServiceError("Der Antrag wurde zwischenzeitlich geändert. Bitte prüfen Sie ihn erneut.");
    await transition(tx, req, "SUBMIT_FOR_APPROVAL", user, { comment: comment || "Zur Freigabe eingereicht" });
    await notify(tx, await roleUserIds(tx, "KLINIKMANAGEMENT"), id, `Freigabe erforderlich: ${req.number}`, `${req.title} – ${formatEuro(totalOf(full))}`);
    await audit(tx, id, user.id, "ZUR_FREIGABE_EINGEREICHT", { dataHash: snapshotHash(full) });
  });
}

// ---------------------------------------------------------------------------
// Klinikmanagement
// ---------------------------------------------------------------------------

export async function approve(id: string, user: SessionUser, expectedVersion: number) {
  const full = await getRequestForUser(id, user);
  const denied = actionDeniedReason("APPROVE", actor(user), full);
  if (denied) throw new ServiceError(denied);
  if (full.version !== expectedVersion) throw new ServiceError("Der Antrag wurde nach dem Öffnen geändert. Bitte prüfen Sie ihn erneut.");

  const decidedAt = new Date();
  const dataHash = snapshotHash(full);
  const mark = { decision: "FREIGEGEBEN" as const, name: user.name, jobTitle: user.jobTitle, userId: user.id, email: user.email, decidedAt, dataHash, method: "FREIGABEVERMERK" };

  // Finale PDF wird VOR der Transaktion erzeugt, damit Freigabe und Dokument gemeinsam gespeichert werden
  const pdfBytes = await renderInvestmentPdf(toPdfData(full, mark, "FREIGEGEBEN"), "final");
  const stored = await storeFile(pdfBytes, { area: "pdf", extension: ".pdf" });

  await prisma.$transaction(async (tx) => {
    const req = await loadForUpdate(tx, id, user);
    if (req.version !== expectedVersion) throw new ServiceError("Der Antrag wurde nach dem Öffnen geändert. Bitte prüfen Sie ihn erneut.");
    const doc = await tx.document.create({
      data: { requestId: id, kind: "ANTRAG_FINAL", fileName: `Investitionsantrag_${full.number}_freigegeben.pdf`, mimeType: "application/pdf", size: stored.size, storageKey: stored.storageKey, sha256: stored.sha256, internal: false, uploadedById: user.id },
    });
    await tx.approval.create({
      data: { requestId: id, decision: "FREIGEGEBEN", userId: user.id, userName: user.name, userEmail: user.email, userJobTitle: user.jobTitle, decidedAt, dataHash, pdfDocumentId: doc.id },
    });
    await transition(tx, req, "APPROVE", user, { comment: "Freigegeben", data: { lockedAt: decidedAt } });
    await audit(tx, id, user.id, "FREIGEGEBEN", { dataHash, pdfSha256: stored.sha256 });
    await notify(tx, [req.applicantId], id, `Ihr Antrag ${req.number} wurde freigegeben`, "Die Bestellung wird nun durch den Einkauf vorbereitet.");
    await notify(tx, [req.assigneeId], id, `Antrag ${req.number} freigegeben`, "Bitte übermitteln Sie den Antrag an den Einkauf.", user.id);
    await notify(tx, await roleUserIds(tx, "EINKAUF"), id, `Freigegebene Investition ${req.number}`, `${req.title} – ${formatEuro(totalOf(full))}`);
  });
}

export async function decide(id: string, user: SessionUser, decision: "RETURN_FOR_REVISION" | "REJECT", reason: string) {
  if (!reason.trim()) throw new ServiceError("Bitte geben Sie eine Begründung an.");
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
      await notify(tx, [req.applicantId], id, `Ihr Antrag ${req.number} wurde abgelehnt`, reason.trim().slice(0, 300));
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
    await notify(tx, [req.applicantId], id, `Ihr Antrag ${req.number} wurde zurückgestellt`, "Der Antrag wird vorerst nicht weiterbearbeitet. Das ist keine Ablehnung.", user.id);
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
    await notify(tx, [req.applicantId], id, `Ihr Antrag ${req.number} wird weiterbearbeitet`, "Die Klinikleitung hat den Antrag wieder aufgenommen.", user.id);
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

export function purchasingEmailDraft(r: FullRequest) {
  const total = totalOf(r);
  const supplier = preferredSupplier(r) ?? "–";
  const subject = `Freigegebene Investition ${r.number}: ${r.title}`;
  const body = [
    "Guten Tag,",
    "",
    "der folgende Investitionsantrag wurde freigegeben und wird zur Bestellung übermittelt:",
    "",
    `Antragsnummer:      ${r.number}`,
    `Investitionsgegenstand: ${r.title}`,
    `Abteilung:          ${r.department}`,
    `Kostenstelle:       ${r.costCenter ?? "–"}`,
    `Investitionssumme:  ${formatEuro(total)}`,
    `Lieferant:          ${supplier}`,
    `PSP-Element:        ${r.pspElement ?? "–"}`,
    "",
    "Der freigegebene Investitionsantrag ist als PDF angehängt.",
    "Hinweis: Diese Übermittlung ist noch keine Bestellung. Bitte bestätigen Sie die Bestellung im InvestPortal.",
    "",
    `Link: ${process.env.APP_BASE_URL ?? "http://localhost:3000"}/antraege/${r.id}`,
    "",
    "Mit freundlichen Grüßen",
    "InvestPortal – Asklepios Klinik Barmbek",
  ].join("\n");
  return { to: process.env.EINKAUF_EMAIL ?? "einkauf@asklepios.test", subject, body };
}

export async function sendToPurchasing(id: string, user: SessionUser, mode: "initial" | "copy") {
  const full = await getRequestForUser(id, user);
  const approval = [...full.approvals].reverse().find((a) => a.decision === "FREIGEGEBEN");
  if (!approval?.pdfDocumentId) throw new ServiceError("Es liegt keine Freigabe mit finalem PDF vor.");
  const draft = purchasingEmailDraft(full);
  const key = purchasingIdempotencyKey(full.id, approval.id);

  if (mode === "initial") {
    const denied = actionDeniedReason("SEND_TO_PURCHASING", actor(user), full);
    if (denied) throw new ServiceError(denied);
    const existing = full.emails.find((e) => e.idempotencyKey === key);
    if (existing?.status === "GESENDET") throw new ServiceError("Der Antrag wurde bereits an den Einkauf übermittelt.");
    if (existing?.status === "AUSSTEHEND" && Date.now() - existing.updatedAt.getTime() < 60_000) throw new ServiceError("Der Versand läuft bereits. Bitte warten Sie einen Moment.");

    let result;
    try {
      result = await sendEmail({ kind: "EINKAUF_UEBERMITTLUNG", requestId: id, to: [draft.to], subject: draft.subject, body: draft.body, idempotencyKey: key, attachmentDocumentId: approval.pdfDocumentId, createdById: user.id });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") throw new ServiceError("Der Versand wurde parallel bereits ausgelöst.");
      throw e;
    }
    if (result.log.status !== "GESENDET") {
      await prisma.auditLog.create({ data: { requestId: id, userId: user.id, action: "EINKAUF_UEBERMITTLUNG_FEHLGESCHLAGEN", details: { error: result.log.error } } });
      throw new ServiceError(`Der E-Mail-Versand ist fehlgeschlagen: ${result.log.error}. Der Status wurde nicht geändert. Sie können den Versand erneut versuchen.`);
    }
    await prisma.$transaction(async (tx) => {
      const req = await loadForUpdate(tx, id, user);
      if (req.status !== "FREIGEGEBEN") return; // bereits durch parallelen Vorgang gesetzt
      await transition(tx, req, "SEND_TO_PURCHASING", user, { comment: `E-Mail an Einkauf (${result.log.actualTo})` });
      await audit(tx, id, user.id, "AN_EINKAUF_UEBERMITTELT", { emailLogId: result.log.id, testMode: result.log.testMode });
    });
    return;
  }

  // Kopie erneut senden – löst ausdrücklich KEINE neue Bestellung und keinen Statuswechsel aus
  const after: RequestStatus[] = ["AN_EINKAUF_UEBERMITTELT", "BESTELLT", "LIEFERUNG_AUSSTEHEND", "GELIEFERT", "ABGESCHLOSSEN"];
  if (!after.includes(full.status) || !hasRole(user, "TECHNIK", "KLINIKMANAGEMENT")) throw new ServiceError("Eine Kopie kann erst nach der Übermittlung versendet werden.");
  const copies = full.emails.filter((e) => e.isDuplicateCopy).length;
  const result = await sendEmail({
    kind: "EINKAUF_KOPIE",
    requestId: id,
    to: [draft.to],
    subject: `KOPIE – KEINE NEUE BESTELLUNG: ${draft.subject}`,
    body: `*** Dies ist eine erneute Zusendung zur Information. Bitte KEINE weitere Bestellung auslösen. ***\n\n${draft.body}`,
    idempotencyKey: `einkauf-kopie:${id}:${approval.id}:${copies + 1}`,
    attachmentDocumentId: approval.pdfDocumentId,
    createdById: user.id,
    isDuplicateCopy: true,
  });
  await prisma.auditLog.create({ data: { requestId: id, userId: user.id, action: "EINKAUF_KOPIE_GESENDET", details: { emailLogId: result.log.id, status: result.log.status } } });
  if (result.log.status !== "GESENDET") throw new ServiceError(`Versand der Kopie fehlgeschlagen: ${result.log.error}`);
}

export interface OrderInput {
  orderNumber: string;
  orderDate: Date | null;
  expectedDeliveryDate: Date | null;
}

export async function confirmOrder(id: string, user: SessionUser, input: OrderInput) {
  if (!input.orderNumber.trim()) throw new ServiceError("Bitte geben Sie die Bestellnummer an.");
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

export async function draftPdf(id: string, user: SessionUser): Promise<{ bytes: Uint8Array; fileName: string }> {
  const r = await getRequestForUser(id, user);
  if (!hasRole(user, "TECHNIK", "KLINIKMANAGEMENT")) throw new NotFoundError();
  return { bytes: await renderInvestmentPdf(toPdfData(r, null), "preview"), fileName: `Investitionsantrag_${r.number}_Vorschau.pdf` };
}

export { STATUS_LABELS };
