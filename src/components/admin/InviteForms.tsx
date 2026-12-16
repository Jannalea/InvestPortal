"use client";

import { useActionState } from "react";
import { Mail, Send } from "lucide-react";
import { inviteUserAction, reinviteUserAction, type InviteResult } from "@/app/actions/invite";
import { SubmitButton } from "@/components/ui/forms";
import { Alert } from "@/components/ui/Card";
import { buttonClass } from "@/components/ui/Button";
import { DepartmentInput } from "@/components/ui/DepartmentInput";
import { toMailto, type InvitationMail } from "@/lib/invite/mail";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "@/lib/format";

/** Ergebnis einer Einladung: E-Mail im E-Mail-Programm (Outlook) öffnen – versendet wird selbst. */
function InvitationReady({ mail }: { mail: InvitationMail }) {
  return (
    <div className="mt-4 space-y-3 rounded-xl border border-brand-200 bg-brand-50/60 p-4 text-sm">
      <p className="font-semibold text-ink-900">Einladung an {mail.to}</p>
      <p className="text-ink-600">Die E-Mail öffnet sich in Outlook und wird von Ihnen selbst versendet. Der persönliche Link ist 14 Tage gültig.</p>
      <a href={toMailto(mail)} className={buttonClass("primary", "md", "w-full whitespace-normal! text-center")}><Mail className="h-4 w-4" />Im E-Mail-Programm öffnen</a>
      <details className="text-ink-600">
        <summary className="cursor-pointer font-medium text-brand-700">Vorschau der E-Mail</summary>
        <div className="mt-2 rounded-lg bg-white p-3">
          <div className="text-xs text-ink-500">Betreff: {mail.subject}</div>
          <pre className="mt-2 font-sans text-xs break-all whitespace-pre-wrap text-ink-800">{mail.body}</pre>
        </div>
      </details>
    </div>
  );
}

function Feedback({ state }: { state: InviteResult }) {
  if (!state) return null;
  if (!state.ok) return <div className="mb-4"><Alert tone="danger">{state.error}</Alert></div>;
  return <div className="mb-4"><Alert tone="success">{state.message}</Alert></div>;
}

export function InviteForm() {
  const [state, action] = useActionState(inviteUserAction, null);
  return (
    <div>
      <form action={action} className="space-y-4" key={state?.ok ? state.mail.link : "form"}>
        <Feedback state={state} />
        <div><label className="label" htmlFor="inv-email">Dienstliche E-Mail-Adresse *</label><input id="inv-email" name="email" type="email" required className="input" placeholder="vorname.nachname@asklepios.com" /></div>
        <div>
          <label className="label" htmlFor="inv-role">Rolle *</label>
          <select id="inv-role" name="role" defaultValue="ANTRAGSTELLER" className="input">
            {ASSIGNABLE_ROLES.map((v) => <option key={v} value={v}>{ROLE_LABELS[v]}</option>)}
          </select>
        </div>
        <div><label className="label" htmlFor="inv-name">Name</label><input id="inv-name" name="name" className="input" placeholder="wird sonst aus der E-Mail-Adresse abgeleitet" /></div>
        <DepartmentInput id="inv-department" required={false} hint={false} />
        <div><label className="label" htmlFor="inv-job">Funktion</label><input id="inv-job" name="jobTitle" className="input" placeholder="z. B. Geschäftsführende Direktion" /></div>
        <SubmitButton className="w-full"><Send className="h-4 w-4" />Einladung erstellen</SubmitButton>
      </form>
      {state?.ok && <InvitationReady mail={state.mail} />}
    </div>
  );
}

export function ReinviteForm({ userId }: { userId: string }) {
  const [state, action] = useActionState(reinviteUserAction, null);
  return (
    <div className="sm:col-span-2">
      <form action={action}>
        <Feedback state={state} />
        <input type="hidden" name="userId" value={userId} />
        <SubmitButton size="sm" variant="secondary"><Send className="h-4 w-4" />Neue Einladung erstellen</SubmitButton>
      </form>
      {state?.ok && <InvitationReady mail={state.mail} />}
    </div>
  );
}
