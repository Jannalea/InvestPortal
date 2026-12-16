import { getCurrentUser } from "@/lib/auth/session";
import { loadSignature } from "@/lib/services/signature";

/** Vorschau der eigenen hinterlegten Unterschrift – nur für die Person selbst. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Nicht angemeldet", { status: 401 });
  const sig = await loadSignature(user.id);
  if (!sig) return new Response("Keine Unterschrift hinterlegt", { status: 404 });
  return new Response(Buffer.from(sig.bytes), { headers: { "Content-Type": sig.mimeType, "Cache-Control": "private, no-store" } });
}
