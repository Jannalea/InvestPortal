"use client";

import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { loginAction } from "@/app/actions/auth";

export function LoginForm({ next }: { next: string }) {
  return (
    <ActionForm action={loginAction} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="email" className="label">E-Mail-Adresse</label>
        <input id="email" name="email" type="email" autoComplete="username" required className="input" placeholder="vorname.nachname@asklepios.com" />
      </div>
      <div>
        <label htmlFor="password" className="label">Passwort</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
      </div>
      <SubmitButton size="lg" className="w-full" pendingText="Anmeldung läuft …">Anmelden</SubmitButton>
    </ActionForm>
  );
}
