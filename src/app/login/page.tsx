import Link from "next/link";
import { Check } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { brand } from "@/config/brand";
import { Logo } from "@/components/layout/Logo";
import { LoginForm } from "./LoginForm";
import { homePathFor } from "@/lib/auth/home";
import { registrationEnabled } from "@/lib/auth/providers";

export const metadata = { title: "Anmeldung" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const current = await getCurrentUser();
  if (current) redirect(homePathFor(current.role));
  const { next } = await searchParams;
  const showTestAccounts = process.env.NODE_ENV !== "production" || process.env.SHOW_TEST_ACCOUNTS === "true";
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-brand-700 lg:block">
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <div>
            {brand.logoOnDarkSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={brand.logoOnDarkSrc} alt={brand.logoAlt} className="h-11 w-auto" />
            ) : (
              <div className="text-sm font-semibold tracking-wider text-brand-100 uppercase">{brand.organisation}</div>
            )}
            {brand.logoOnDarkSrc && <div className="mt-3 text-sm font-medium text-white/85">{brand.location}</div>}
          </div>
          <div>
            <span className="mb-6 block h-1.5 w-16 rounded-full bg-accent-500" aria-hidden />
            <h1 className="text-4xl leading-tight font-bold tracking-tight">{brand.appName}</h1>
            <p className="mt-2 text-xl text-brand-100">{brand.appTagline}</p>
            <ul className="mt-10 space-y-4 text-brand-50">
              {["Jederzeit sehen, wo Ihre Investition steht", "Digitaler Workflow statt E-Mails und Excel-Listen", "Lückenlose Dokumentation jedes Bearbeitungsschritts"].map((t) => (
                <li key={t} className="flex items-center gap-3">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15"><Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden /></span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="text-xs text-brand-200">Registrierung mit dienstlicher E-Mail-Adresse und eigenem Passwort</div>
        </div>
      </div>
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden">
            <Logo />
          </div>
          <h2 className="text-2xl font-bold text-ink-900">Anmelden</h2>
          <p className="mt-1 text-sm text-ink-500">Mit Ihrer dienstlichen E-Mail-Adresse.</p>
          <div className="mt-8">
            <LoginForm next={next ?? ""} />
          </div>
          {registrationEnabled() ? (
            <p className="mt-6 text-sm text-ink-500">
              Noch kein Konto?{" "}
              <Link href="/registrieren" className="font-semibold text-brand-700 hover:underline">
                Jetzt registrieren
              </Link>
            </p>
          ) : (
            <p className="mt-6 text-sm text-ink-500">Noch kein Konto? Bitte wenden Sie sich an die Administration des InvestPortals.</p>
          )}
          {showTestAccounts && (
            <div className="mt-10 rounded-2xl border border-dashed border-ink-300 bg-white p-5 text-sm">
              <div className="font-semibold text-ink-800">Testkonten (nur Entwicklung)</div>
              <p className="mt-1 text-xs text-ink-500">Passwort: Wert von <code className="rounded bg-ink-100 px-1">SEED_PASSWORD</code> aus der .env</p>
              <ul className="mt-3 space-y-1 text-ink-600">
                <li><code>admin@asklepios.test</code> – Administrator</li>
                <li><code>m.schulz@asklepios.test</code> – Antragstellerin</li>
                <li><code>t.berg@asklepios.test</code> – Technik / Medizintechnik / IT</li>
                <li><code>j.boehe@asklepios.test</code> – Klinikmanagement</li>
                <li><code>einkauf@asklepios.test</code> – Einkauf</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
