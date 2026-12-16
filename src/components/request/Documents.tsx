import { Download, FileText, Image as ImageIcon, Lock, Paperclip, ShieldCheck, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { deleteDocumentAction, uploadDocumentsAction } from "@/app/actions/requests";
import { ConfirmActionDialog } from "@/components/ui/Dialog";
import { canDeleteDocument, type Actor } from "@/lib/permissions";
import { DOCUMENT_KIND_LABELS, formatDateTime } from "@/lib/format";
import type { FullRequest } from "@/lib/services/queries";

const size = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function Documents({ request, showInternal, canUpload, actor }: { request: FullRequest; showInternal: boolean; canUpload: boolean; actor: Actor }) {
  const docs = request.documents.filter((d) => showInternal || !d.internal).sort((a, b) => (a.kind === "ANTRAG_FINAL" ? -1 : b.kind === "ANTRAG_FINAL" ? 1 : 0));
  return (
    <Card id="dokumente">
      <CardHeader icon={<Paperclip className="h-5 w-5" />} title="Dokumente" description={`${docs.length} Datei(en)`} />
      <CardBody>
        {docs.length === 0 ? (
          <p className="text-sm text-ink-500">Keine Dokumente vorhanden.</p>
        ) : (
          <ul className="divide-y divide-ink-100">
            {docs.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-3">
                <span className={d.kind === "ANTRAG_FINAL" ? "rounded-lg bg-success-50 p-2 text-success-700" : "rounded-lg bg-ink-100 p-2 text-ink-500"}>
                  {d.kind === "ANTRAG_FINAL" ? <ShieldCheck className="h-4 w-4" /> : d.mimeType.startsWith("image/") ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <a href={`/dokumente/${d.id}`} target="_blank" rel="noopener" className="block truncate text-sm font-medium text-ink-900 hover:text-brand-700 hover:underline">{d.fileName}</a>
                  <div className="text-xs text-ink-500">
                    {DOCUMENT_KIND_LABELS[d.kind]} · {size(d.size)} · {d.uploadedBy.name} · {formatDateTime(d.createdAt)}
                    {d.internal && <span className="ml-1 inline-flex items-center gap-0.5 text-warning-700"><Lock className="h-3 w-3" />intern</span>}
                  </div>
                </div>
                <a href={`/dokumente/${d.id}?download=1`} className="rounded-lg p-2 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label={`${d.fileName} herunterladen`}>
                  <Download className="h-4 w-4" />
                </a>
                {canDeleteDocument(actor, request, { uploadedById: d.uploadedById, kind: d.kind, linked: Boolean(d.offer || d.approval) }) && (
                  <ConfirmActionDialog
                    trigger={<Trash2 className="h-4 w-4" aria-label={`${d.fileName} löschen`} />}
                    triggerVariant="ghost"
                    triggerSize="sm"
                    triggerClassName="px-2! text-ink-400 hover:text-danger-700"
                    title="Dokument löschen"
                    description={<>Soll „{d.fileName}“ wirklich gelöscht werden? Die Löschung wird im Verlauf dokumentiert.</>}
                    confirmLabel="Löschen"
                    confirmVariant="danger"
                    action={deleteDocumentAction}
                    hidden={{ requestId: request.id, documentId: d.id }}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {canUpload && (
          <ActionForm action={uploadDocumentsAction} resetOnSuccess className="mt-4 rounded-xl border border-dashed border-ink-300 bg-ink-50/50 p-4">
            <input type="hidden" name="requestId" value={request.id} />
            <div className="flex flex-col gap-3">
              <div className="flex-1">
                <label className="label" htmlFor="doc-files">Dokument hinzufügen</label>
                <input id="doc-files" type="file" name="files" multiple required className="block w-full text-sm text-ink-600 file:mr-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold file:text-brand-700 file:shadow-xs" />
              </div>
              <select name="kind" className="input" aria-label="Dokumentart">
                <option value="SONSTIGES">Dokument</option>
                <option value="FOTO">Foto</option>
                <option value="ANGEBOT">Angebot</option>
              </select>
              <SubmitButton variant="secondary">Hochladen</SubmitButton>
            </div>
          </ActionForm>
        )}
      </CardBody>
    </Card>
  );
}
