import { getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { canViewInternal, canViewRequest } from "@/lib/permissions";
import { readStoredFile } from "@/lib/storage";

/** Dokumentenabruf mit Berechtigungsprüfung je Anfrage. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await params;
  const doc = await prisma.document.findUnique({ where: { id }, include: { request: { select: { applicantId: true, assigneeId: true, status: true, applicant: { select: { department: true } } } } } });
  const actor = { id: user.id, role: user.role, isAdmin: user.isAdmin, department: user.department };
  if (!doc || !canViewRequest(actor, doc.request) || (doc.internal && !canViewInternal(actor, doc.request))) {
    return new Response("Nicht gefunden", { status: 404 });
  }
  const bytes = await readStoredFile(doc.storageKey);
  const download = new URL(req.url).searchParams.has("download");
  const inlineSafe = doc.mimeType === "application/pdf" || doc.mimeType.startsWith("image/");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": `${download || !inlineSafe ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
