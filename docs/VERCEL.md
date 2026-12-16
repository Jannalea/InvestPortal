# InvestPortal online stellen mit Vercel

Vercel betreibt die Anwendung direkt aus dem GitHub-Repository. Jede Änderung auf GitHub (Branch `main`)
wird automatisch neu veröffentlicht. Die Datenbank (PostgreSQL) stellt Neon über Vercel bereit.
Ergebnis: eine feste Adresse wie `https://investportal.vercel.app`.

> **Vor echtem Betrieb:** Sobald echte Anträge mit Personendaten erfasst werden, liegen diese bei Vercel/Neon
> (Rechenzentrum Frankfurt). Für den Produktivbetrieb Zustimmung von IT und Datenschutz einholen.
> Der kostenlose Hobby-Tarif von Vercel ist laut Vercel nur für private, nicht-kommerzielle Nutzung gedacht.

## Was im Repository schon vorbereitet ist

| Datei | Zweck |
|---|---|
| `vercel.json` | Build-Befehl, Region Frankfurt (`fra1`) |
| `scripts/vercel-build.sh` | prüft Einstellungen → Datenbank-Migrationen → Administrator anlegen → Build |
| `prisma/bootstrap.ts` | legt den ersten Administrator aus `ADMIN_*` an (nur wenn noch nicht vorhanden) |
| `src/lib/storage.ts` | auf Vercel werden Uploads und PDFs **in der Datenbank** gespeichert (Dateisystem ist dort nur lesbar) |

Automatisch auf Vercel: keine Testkonten, Selbstregistrierung eingeschaltet (Rolle Antragsteller; weitere Rollen vergibt der Administrator),
Das Portal versendet keine E-Mails: Einladungen und die Übermittlung an den Einkauf werden im eigenen E-Mail-Programm (Outlook) geöffnet und selbst versendet. Uploads max. 4 MB je Datei.

## Schritt für Schritt

### 1. Konto anlegen
<https://vercel.com/signup> → **Hobby** → Name eingeben → **Continue with GitHub** und anmelden.

### 2. Projekt importieren
**Add New… → Project** → bei *Import Git Repository* ggf. **Install** bzw. **Adjust GitHub App Permissions**
(Zugriff nur auf `InvestPortal` reicht) → bei `InvestPortal` auf **Import**.

### 3. Einstellungen eintragen
Auf der Seite *Configure Project*:
- **Project Name:** z. B. `investportal` (bestimmt die Adresse `investportal.vercel.app`, falls noch frei)
- **Framework Preset:** Next.js (wird erkannt) – sonst nichts ändern
- **Environment Variables** aufklappen und eintragen:

| Key | Value |
|---|---|
| `SESSION_SECRET` | mind. 32 zufällige Zeichen (z. B. aus einem Passwort-Generator). Geheim halten. |
| `ADMIN_EMAIL` | deine dienstliche Adresse, z. B. `vorname.nachname@asklepios.com` |
| `ADMIN_NAME` | dein Name |
| `ADMIN_PASSWORD` | dein Passwort für die erste Anmeldung (mind. 10 Zeichen, Buchstaben und Ziffern) |
| `ALLOWED_EMAIL_DOMAINS` | wird online ignoriert – auf Vercel sind **nur `@asklepios.com`-Adressen** zugelassen |

Dann **Deploy**. Der erste Versuch **bricht ab** mit „DATABASE_URL fehlt“ – das ist richtig, die Datenbank kommt im nächsten Schritt.

### 4. Datenbank anlegen
Im Projekt oben den Reiter **Storage** → **Create Database** → **Neon** (Serverless Postgres) → **Continue**
→ Region **Frankfurt (eu-central-1)**, Tarif **Free** → **Create** → mit dem Projekt **InvestPortal** verbinden
(alle Umgebungen angehakt lassen, kein Präfix eintragen) → **Connect**.

### 5. Erneut veröffentlichen
Reiter **Deployments** → oberster Eintrag → Menü **⋯** → **Redeploy**. Nach 2–3 Minuten steht dort **Ready**.
Mit **Visit** (oder unter *Domains*) öffnest du das InvestPortal.

### 6. Anmelden und Konten anlegen
Mit `ADMIN_EMAIL` / `ADMIN_PASSWORD` anmelden → Menü **Benutzerverwaltung** → Konten für Technik,
Klinikmanagement und Antragsteller einladen.

## Später

- **Adresse ändern:** Projekt → Settings → Domains (z. B. `investportal-barmbek.vercel.app`, eigene Domain über die IT).
- **Änderungen:** Alles, was auf GitHub in `main` landet, ist nach wenigen Minuten online.
- **Demodaten** (Testkonten `@asklepios.test` mit Beispielanträgen): vor dem allerersten erfolgreichen Deployment
  `SEED_DEMO_DATA=true` und `SEED_PASSWORD=<Passwort>` setzen. Hinweis: Online sind nur `@asklepios.com`-Adressen zugelassen, die Demo-Konten (`@asklepios.test`) können sich dort also nicht anmelden.
  Nur für Vorführungen.
- **Automatischer E-Mail-Versand** (derzeit bewusst nicht genutzt): `MAIL_TRANSPORT=smtp` + `SMTP_*` bzw. künftig Outlook/Graph,
  `MAIL_MODE=live` erst nach Freigabe.
- **Fehlersuche:** Deployments → Eintrag → *Build Logs* (Build) bzw. Reiter *Logs* (Laufzeit).
