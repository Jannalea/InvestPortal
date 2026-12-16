import { getCurrentUser } from "@/lib/auth/session";
import { purchasingEml } from "@/lib/services/requests";
import { NotFoundError, ServiceError } from "@/lib/services/errors";

/**
 * E-Mail an den Einkauf als .eml (Outlook-Entwurf mit freigegebenem PDF im Anhang).
 * Ändert nichts am Antrag – den Status setzt die Server Action beim ersten Öffnen.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await params;
  try {
    const { eml, fileName } = await purchasingEml(id, user);
    return new Response(eml, {
      headers: {
        "Content-Type": "message/rfc822; charset=utf-8",
        "Content-Disposition": `attachment; filename="einkauf.eml"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof NotFoundError) return new Response("Nicht gefunden", { status: 404 });
    if (e instanceof ServiceError) return new Response(e.message, { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    throw e;
  }
}
