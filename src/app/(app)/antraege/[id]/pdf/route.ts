import { getCurrentUser } from "@/lib/auth/session";
import { draftPdf } from "@/lib/services/requests";
import { NotFoundError } from "@/lib/services/errors";

/** PDF-Vorschau, erzeugt live aus dem aktuellen Datenbestand (keine doppelte Dateneingabe). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await params;
  try {
    const { bytes, fileName } = await draftPdf(id, user);
    return new Response(Buffer.from(bytes), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${fileName}"`, "Cache-Control": "no-store" },
    });
  } catch (e) {
    if (e instanceof NotFoundError) return new Response("Nicht gefunden", { status: 404 });
    throw e;
  }
}
