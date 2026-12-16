import { redirect } from "next/navigation";
import { PenLine, Trash2, Upload } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Alert, Card, CardBody, CardHeader, PageHeader } from "@/components/ui/Card";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { ConfirmActionDialog } from "@/components/ui/Dialog";
import { removeSignatureAction, uploadSignatureAction } from "@/app/actions/misc";
import { canHaveSignature } from "@/lib/services/signature";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Meine Unterschrift" };

export default async function SignaturePage() {
  const user = await requireUser();
  if (!canHaveSignature(user)) redirect("/antraege");
  const u = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { signatureKey: true, signatureUpdatedAt: true } });
  const has = Boolean(u.signatureKey);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Meine Unterschrift" description="Deine Unterschrift wird bei deiner Freigabe automatisch mit Datum in das Feld „d) Auftragsfreigabe Geschäftsführung – Unterschrift“ der Investitionsanforderung eingefügt." />
      <div className="space-y-6">
        <Card>
          <CardHeader icon={<PenLine className="h-5 w-5" />} title="Hinterlegte Unterschrift" description={has ? `Zuletzt geändert am ${formatDateTime(u.signatureUpdatedAt)}` : "Noch keine Unterschrift hinterlegt."} />
          <CardBody className="space-y-5">
            {has ? (
              <div className="flex min-h-28 items-center justify-center rounded-xl border border-ink-200 bg-white p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/unterschrift/bild?v=${u.signatureUpdatedAt?.getTime() ?? 0}`} alt="Hinterlegte Unterschrift" className="max-h-28 max-w-full object-contain" />
              </div>
            ) : (
              <Alert tone="info">Ohne hinterlegte Unterschrift steht im Unterschriftsfeld nur dein Name („gez. …“).</Alert>
            )}
            <ActionForm action={uploadSignatureAction} encType="multipart/form-data" resetOnSuccess className="space-y-3 rounded-xl border border-dashed border-ink-300 bg-ink-50/50 p-4">
              <label className="label" htmlFor="signature">{has ? "Unterschrift ersetzen" : "Unterschrift hochladen"}</label>
              <input id="signature" name="signature" type="file" accept="image/png,image/jpeg" required className="block w-full text-sm text-ink-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand-700 file:shadow-xs" />
              <p className="hint">PNG (am besten mit transparentem Hintergrund) oder JPG, max. 1 MB. Tipp: Unterschrift mit dunklem Stift auf weißem Papier, eng zugeschnitten.</p>
              <SubmitButton variant="secondary"><Upload className="h-4 w-4" />Speichern</SubmitButton>
            </ActionForm>
            {has && (
              <ConfirmActionDialog trigger={<><Trash2 className="h-4 w-4" />Unterschrift entfernen</>} triggerVariant="ghost" triggerSize="sm" triggerClassName="text-danger-700" title="Unterschrift entfernen" description="Künftige Freigaben erhalten dann kein Unterschriftsbild. Bereits erzeugte PDFs bleiben unverändert." confirmLabel="Entfernen" confirmVariant="danger" action={removeSignatureAction} hidden={{}} />
            )}
          </CardBody>
        </Card>
        <Alert tone="warning" title="Wichtig">
          Das eingefügte Unterschriftsbild ist keine qualifizierte elektronische Signatur. Nur du selbst kannst deine Unterschrift hochladen, ansehen oder verwenden – sie wird ausschließlich bei deiner eigenen Freigabe eingesetzt. Jede Freigabe wird zusätzlich mit Name, Benutzerkennung, Zeitpunkt und Prüfsumme dokumentiert.
        </Alert>
      </div>
    </div>
  );
}
