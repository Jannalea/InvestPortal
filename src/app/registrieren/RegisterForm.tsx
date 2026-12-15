"use client";

import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { registerAction } from "@/app/actions/auth";

export function RegisterForm() {
  return (
    <ActionForm action={registerAction} className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label" htmlFor="name">Vor- und Nachname *</label>
        <input id="name" name="name" required className="input" autoComplete="name" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="email">Dienstliche E-Mail-Adresse *</label>
        <input id="email" name="email" type="email" required className="input" autoComplete="email" />
      </div>
      <div>
        <label className="label" htmlFor="department">Abteilung / Station</label>
        <input id="department" name="department" className="input" />
      </div>
      <div>
        <label className="label" htmlFor="phone">Telefon (Durchwahl)</label>
        <input id="phone" name="phone" className="input" />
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
        <SubmitButton size="lg" className="w-full">Konto anlegen</SubmitButton>
      </div>
    </ActionForm>
  );
}
