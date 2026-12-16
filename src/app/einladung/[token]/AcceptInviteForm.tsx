"use client";

import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { DepartmentInput } from "@/components/ui/DepartmentInput";
import { acceptInvitationAction } from "@/app/actions/invite";

export function AcceptInviteForm({ token, name, department, phone, departments }: { token: string; name: string; department: string | null; phone: string | null; departments: string[] }) {
  return (
    <ActionForm action={acceptInvitationAction} className="grid gap-5 sm:grid-cols-2">
      <input type="hidden" name="token" value={token} />
      <div className="sm:col-span-2">
        <label className="label" htmlFor="name">Vor- und Nachname *</label>
        <input id="name" name="name" required defaultValue={name} className="input" autoComplete="name" />
      </div>
      <DepartmentInput suggestions={departments} defaultValue={department} />
      <div>
        <label className="label" htmlFor="phone">Telefon (Durchwahl)</label>
        <input id="phone" name="phone" defaultValue={phone ?? ""} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="password">Passwort *</label>
        <input id="password" name="password" type="password" required minLength={10} className="input" autoComplete="new-password" />
        <p className="hint">Mind. 10 Zeichen, Buchstaben und Ziffern.</p>
      </div>
      <div>
        <label className="label" htmlFor="password2">Passwort wiederholen *</label>
        <input id="password2" name="password2" type="password" required className="input" autoComplete="new-password" />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton size="lg" className="w-full">Passwort speichern und anmelden</SubmitButton>
      </div>
    </ActionForm>
  );
}
