import { requireAdmin } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader, PageHeader, Alert } from "@/components/ui/Card";
import { ActionForm, SubmitButton } from "@/components/ui/forms";
import { deleteUserAction, updateUserAction } from "@/app/actions/misc";
import { ConfirmActionDialog } from "@/components/ui/Dialog";
import { DepartmentInput } from "@/components/ui/DepartmentInput";
import { Trash2 } from "lucide-react";
import { InviteForm, ReinviteForm } from "@/components/admin/InviteForms";
import { ASSIGNABLE_ROLES, ROLE_LABELS, formatDate } from "@/lib/format";

export const metadata = { title: "Benutzerverwaltung" };

const roleOptions = ASSIGNABLE_ROLES.map((v) => <option key={v} value={v}>{ROLE_LABELS[v]}</option>);

export default async function UsersPage() {
  const me = await requireAdmin();
  const users = await prisma.user.findMany({ where: { deletedAt: null }, orderBy: [{ createdAt: "desc" }] });
  const now = new Date();
  const pendingCount = users.filter((u) => !u.passwordHash).length;
  return (
    <>
      <PageHeader title="Benutzer- und Rollenverwaltung" description="Alle registrierten Benutzer – neueste zuerst. Wer sich selbst registriert, erhält die Rolle Antragsteller; weitere Rollen und Administratorrechte werden hier vergeben." />
      <div className="mb-6"><Alert tone="info">Rollen: Antragsteller · Technik / Medizintechnik / IT (inkl. Betriebstechnik) · Klinikmanagement (Geschäftsführende Direktion bzw. Klinikmanagement, Freigabeberechtigung). Administratoren haben zusätzlich alle Rechte aller Rollen.</Alert></div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={`Registrierte Benutzer (${users.length})`} description={`${users.filter((u) => u.active && u.passwordHash).length} aktiv · ${pendingCount} Einladung(en) offen · ${users.filter((u) => u.isAdmin).length} Administrator(en) · Zum Bearbeiten auf einen Eintrag klicken.`} />
          <ul className="divide-y divide-ink-100">
            {users.map((u) => (
              <li key={u.id} className="px-5 py-4 sm:px-6">
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="font-semibold text-ink-900">{u.name}</span>
                      {!u.active && <span className="ml-2 text-xs font-semibold text-danger-600">deaktiviert</span>}
                      {u.isAdmin && <span className="ml-2 text-xs font-semibold text-brand-700">Admin</span>}
                      {!u.passwordHash && (u.inviteExpiresAt && u.inviteExpiresAt > now
                        ? <span className="ml-2 rounded-full bg-info-50 px-2 py-0.5 text-xs font-semibold text-info-700">Einladung offen bis {formatDate(u.inviteExpiresAt)}</span>
                        : <span className="ml-2 rounded-full bg-warning-50 px-2 py-0.5 text-xs font-semibold text-warning-800">{u.invitedAt ? "Einladung abgelaufen" : "Noch kein Passwort"}</span>)}
                      <span className="block text-sm text-ink-500">{u.email}{u.department ? ` · ${u.department}` : ""} · seit {formatDate(u.createdAt)}</span>
                    </span>
                    <span className="rounded-full bg-ink-100 px-3 py-1 text-xs font-semibold text-ink-700">{ROLE_LABELS[u.role]}</span>
                  </summary>
                  <ActionForm action={updateUserAction} className="mt-4 grid gap-3 rounded-xl bg-ink-50 p-4 sm:grid-cols-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <div><label className="label">Rolle</label><select name="role" defaultValue={u.role} className="input">{roleOptions}</select></div>
                    <DepartmentInput id={`dep-${u.id}`} defaultValue={u.department} required={false} hint={false} />
                    <div><label className="label">Funktion (für Freigabevermerk)</label><input name="jobTitle" defaultValue={u.jobTitle ?? ""} className="input" placeholder="z. B. Geschäftsführende Direktion" /></div>
                    <div><label className="label">Neues Passwort (optional)</label><input name="newPassword" type="password" autoComplete="new-password" className="input" /></div>
                    <div className="flex items-end gap-4 text-sm">
                      <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={u.active} disabled={u.id === me.id} />aktiv</label>
                      <label className="flex items-center gap-2"><input type="checkbox" name="isAdmin" defaultChecked={u.isAdmin} disabled={u.id === me.id} />Admin</label>
                      {u.id === me.id && <><input type="hidden" name="active" value="on" /><input type="hidden" name="isAdmin" value="on" /></>}
                    </div>
                    <div className="sm:col-span-2"><SubmitButton size="sm">Speichern</SubmitButton></div>
                  </ActionForm>
                  {!u.passwordHash && <div className="mt-3"><ReinviteForm userId={u.id} /></div>}
                  {u.id !== me.id && (
                    <div className="mt-3 flex justify-end">
                      <ConfirmActionDialog
                        trigger={<><Trash2 className="h-4 w-4" />Benutzer löschen</>}
                        triggerVariant="ghost"
                        triggerSize="sm"
                        triggerClassName="text-danger-700"
                        title="Benutzer löschen"
                        description={<>Soll <strong>{u.name}</strong> ({u.email}) gelöscht werden? Die Person kann sich danach nicht mehr anmelden. Hat sie bereits an Anträgen mitgewirkt, bleibt ihr Name im Verlauf sichtbar; E-Mail-Adresse und Passwort werden entfernt.</>}
                        confirmLabel="Endgültig löschen"
                        confirmVariant="danger"
                        action={deleteUserAction}
                        hidden={{ userId: u.id }}
                      />
                    </div>
                  )}
                </details>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Kollegin / Kollegen einladen" description="E-Mail-Adresse und Rolle angeben – die eingeladene Person vergibt ihr Passwort selbst." />
          <CardBody>
            <InviteForm />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
