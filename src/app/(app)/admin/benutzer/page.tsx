import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader, PageHeader, Alert } from "@/components/ui/Card";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { createUserAction, updateUserAction } from "@/app/actions/misc";
import { ROLE_LABELS, formatDate } from "@/lib/format";

export const metadata = { title: "Benutzerverwaltung" };

const roleOptions = Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>);

export default async function UsersPage() {
  const me = await requireAdmin();
  const users = await prisma.user.findMany({ orderBy: [{ createdAt: "desc" }] });
  return (
    <>
      <PageHeader title="Benutzer- und Rollenverwaltung" description="Alle registrierten Benutzer – neueste zuerst. Wer sich selbst registriert, erhält die Rolle Antragsteller; weitere Rollen und Administratorrechte werden hier vergeben." />
      <div className="mb-6"><Alert tone="info">Rollen: Antragsteller · Technik (Medizintechnik, Betriebstechnik, IT) · Klinikmanagement (Geschäftsführende Direktion bzw. Klinikmanagement, Freigabeberechtigung) · Einkauf. Administratoren haben zusätzlich alle Rechte aller Rollen.</Alert></div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={`Registrierte Benutzer (${users.length})`} description={`${users.filter((u) => u.active).length} aktiv · ${users.filter((u) => u.isAdmin).length} Administrator(en) · Zum Bearbeiten auf einen Eintrag klicken.`} />
          <ul className="divide-y divide-ink-100">
            {users.map((u) => (
              <li key={u.id} className="px-5 py-4 sm:px-6">
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="font-semibold text-ink-900">{u.name}</span>
                      {!u.active && <span className="ml-2 text-xs font-semibold text-danger-600">deaktiviert</span>}
                      {u.isAdmin && <span className="ml-2 text-xs font-semibold text-brand-700">Admin</span>}
                      <span className="block text-sm text-ink-500">{u.email} · seit {formatDate(u.createdAt)}</span>
                    </span>
                    <span className="rounded-full bg-ink-100 px-3 py-1 text-xs font-semibold text-ink-700">{ROLE_LABELS[u.role]}</span>
                  </summary>
                  <ActionForm action={updateUserAction} className="mt-4 grid gap-3 rounded-xl bg-ink-50 p-4 sm:grid-cols-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <div><label className="label">Rolle</label><select name="role" defaultValue={u.role} className="input">{roleOptions}</select></div>
                    <div><label className="label">Funktion (für Freigabevermerk)</label><input name="jobTitle" defaultValue={u.jobTitle ?? ""} className="input" placeholder="z. B. Geschäftsführende Direktion" /></div>
                    <div><label className="label">Neues Passwort (optional)</label><input name="newPassword" type="password" autoComplete="new-password" className="input" /></div>
                    <div className="flex items-end gap-4 text-sm">
                      <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={u.active} disabled={u.id === me.id} />aktiv</label>
                      <label className="flex items-center gap-2"><input type="checkbox" name="isAdmin" defaultChecked={u.isAdmin} disabled={u.id === me.id} />Admin</label>
                      {u.id === me.id && <><input type="hidden" name="active" value="on" /><input type="hidden" name="isAdmin" value="on" /></>}
                    </div>
                    <div className="sm:col-span-2"><SubmitButton size="sm">Speichern</SubmitButton></div>
                  </ActionForm>
                </details>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Neuen Benutzer anlegen" />
          <CardBody>
            <ActionForm action={createUserAction} resetOnSuccess className="space-y-4">
              <div><label className="label">Name *</label><input name="name" required className="input" /></div>
              <div><label className="label">E-Mail *</label><input name="email" type="email" required className="input" /></div>
              <div><label className="label">Rolle *</label><select name="role" className="input">{roleOptions}</select></div>
              <div><label className="label">Abteilung</label><input name="department" className="input" /></div>
              <div><label className="label">Funktion</label><input name="jobTitle" className="input" /></div>
              <div><label className="label">Startpasswort *</label><input name="password" type="password" required minLength={10} className="input" autoComplete="new-password" /></div>
              <SubmitButton className="w-full">Benutzer anlegen</SubmitButton>
            </ActionForm>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
