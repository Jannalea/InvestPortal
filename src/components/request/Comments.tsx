import { Lock, MessageCircleQuestion, MessagesSquare } from "lucide-react";
import { Card, CardBody, CardHeader, EmptyState } from "@/components/ui/Card";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { addCommentAction } from "@/app/actions/requests";
import { formatDateTime, ROLE_LABELS } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { FullRequest } from "@/lib/services/queries";

export function Comments({ request, currentUserId, showInternal, canWrite, canWriteInternal, awaitingAnswer }: { request: FullRequest; currentUserId: string; showInternal: boolean; canWrite: boolean; canWriteInternal: boolean; awaitingAnswer: boolean }) {
  const comments = request.comments.filter((c) => showInternal || !c.internal);
  return (
    <Card id="nachrichten">
      <CardHeader icon={<MessagesSquare className="h-5 w-5" />} title="Nachrichten & Rückfragen" description={showInternal ? "Interne Kommentare sind für Antragsteller nicht sichtbar." : "Ihr direkter Draht zur Technik / Medizintechnik / IT."} />
      <CardBody>
        {comments.length === 0 ? (
          <EmptyState title="Noch keine Nachrichten" description="Hier erscheinen Rückfragen und Antworten in chronologischer Reihenfolge." />
        ) : (
          <ol className="space-y-4">
            {comments.map((c) => {
              const mine = c.authorId === currentUserId;
              return (
                <li key={c.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[80%]",
                      c.internal ? "border border-dashed border-warning-300 bg-warning-50/60" : mine ? "bg-brand-700 text-white" : "bg-ink-100 text-ink-900",
                      c.isQuestion && !c.answeredAt && "ring-2 ring-warning-400",
                    )}
                  >
                    <div className={cn("mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs", mine && !c.internal ? "text-brand-100" : "text-ink-500")}>
                      <span className="font-semibold">{c.author.name}</span>
                      <span>· {ROLE_LABELS[c.author.role]}</span>
                      <span>· {formatDateTime(c.createdAt)}</span>
                      {c.internal && <span className="inline-flex items-center gap-1 font-semibold text-warning-700"><Lock className="h-3 w-3" />intern</span>}
                      {c.isQuestion && <span className={cn("inline-flex items-center gap-1 font-semibold", mine ? "text-warning-200" : "text-warning-700")}><MessageCircleQuestion className="h-3 w-3" />Rückfrage{c.answeredAt ? " (beantwortet)" : ""}</span>}
                    </div>
                    <p className="text-sm whitespace-pre-line">{c.body}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {canWrite && (
          <ActionForm action={addCommentAction} resetOnSuccess className="mt-6 border-t border-ink-100 pt-5">
            <input type="hidden" name="requestId" value={request.id} />
            <label htmlFor="comment-body" className="label">{awaitingAnswer ? "Ihre Antwort auf die Rückfrage" : "Neue Nachricht"}</label>
            <textarea id="comment-body" name="body" rows={3} required maxLength={5000} className={cn("input", awaitingAnswer && "border-warning-400 ring-4 ring-warning-100")} placeholder={awaitingAnswer ? "Bitte beantworten Sie hier die Rückfrage …" : "Nachricht schreiben …"} />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              {canWriteInternal ? (
                <label className="inline-flex items-center gap-2 text-sm text-ink-600">
                  <input type="checkbox" name="internal" className="h-4 w-4 rounded border-ink-300 text-brand-600" />
                  Interner Kommentar (nicht für Antragsteller sichtbar)
                </label>
              ) : <span />}
              <SubmitButton>{awaitingAnswer ? "Antwort senden" : "Nachricht senden"}</SubmitButton>
            </div>
          </ActionForm>
        )}
      </CardBody>
    </Card>
  );
}
