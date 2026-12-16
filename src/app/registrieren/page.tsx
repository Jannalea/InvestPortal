import Link from "next/link";
import { Logo } from "@/components/layout/Logo";
import { redirect } from "next/navigation";
import { allowedEmailDomains, registrationEnabled } from "@/lib/auth/providers";
import { RegisterForm } from "./RegisterForm";
import { departmentSuggestions } from "@/lib/services/departments";

export const metadata = { title: "Registrierung" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  if (!registrationEnabled()) redirect("/login");
  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="card w-full max-w-lg p-8">
        <Logo />
        <h1 className="mt-8 text-2xl font-bold text-ink-900">Konto anlegen</h1>
        <p className="mt-1 text-sm text-ink-500">
          Jede Mitarbeiterin und jeder Mitarbeiter mit dienstlicher E-Mail-Adresse ({allowedEmailDomains().map((d) => "@" + d).join(", ")}) kann konkrete Investitions- und Beschaffungsanforderungen einreichen. Neue Konten erhalten die Rolle Antragsteller.
        </p>
        <div className="mt-8">
          <RegisterForm departments={await departmentSuggestions()} />
        </div>
        <p className="mt-6 text-sm text-ink-500">
          Bereits registriert? <Link href="/login" className="font-semibold text-brand-700 hover:underline">Zur Anmeldung</Link>
        </p>
      </div>
    </div>
  );
}
