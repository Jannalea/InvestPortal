import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { Alert } from "@/components/ui/Card";
import { ROLE_LABELS } from "@/lib/format";
import { findInvitation } from "@/lib/invite/lookup";
import { departmentSuggestions } from "@/lib/services/departments";
import { AcceptInviteForm } from "./AcceptInviteForm";

export const metadata = { title: "Einladung annehmen", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await findInvitation(token);
  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="card w-full max-w-lg p-8">
        <Logo />
        {!user ? (
          <>
            <h1 className="mt-8 text-2xl font-bold text-ink-900">Einladung ungültig</h1>
            <div className="mt-4">
              <Alert tone="warning">Dieser Einladungslink ist abgelaufen, wurde bereits verwendet oder ist nicht korrekt. Bitte wenden Sie sich an die Administration des InvestPortals für eine neue Einladung.</Alert>
            </div>
            <p className="mt-6 text-sm text-ink-500">Bereits ein Passwort vergeben? <Link href="/login" className="font-semibold text-brand-700 hover:underline">Zur Anmeldung</Link></p>
          </>
        ) : (
          <>
            <h1 className="mt-8 text-2xl font-bold text-ink-900">Willkommen im InvestPortal</h1>
            <p className="mt-1 text-sm text-ink-500">
              Sie wurden als <strong>{ROLE_LABELS[user.role]}</strong> eingeladen ({user.email}). Bitte prüfen Sie Ihre Angaben und vergeben Sie Ihr persönliches Passwort.
            </p>
            <div className="mt-8">
              <AcceptInviteForm token={token} name={user.name} department={user.department} phone={user.phone} departments={await departmentSuggestions()} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
