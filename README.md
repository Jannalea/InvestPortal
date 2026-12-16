# InvestPortal

**Digitales Investitionsmanagement – Asklepios Klinik Barmbek** (Prototyp)

Das InvestPortal digitalisiert den gesamten Investitionsprozess – vom Investitionswunsch einer Station
über die technische Prüfung, Angebotseinholung und Freigabe durch das Klinikmanagement bis zur
Bestellung und Lieferung. Jeder Schritt erfolgt direkt in der Anwendung; der Status aktualisiert sich
automatisch, und jeder Bearbeitungsschritt wird lückenlos dokumentiert. **Keine Excel-Liste, keine doppelte Dateneingabe.**

---

## Inhalt

1. [Funktionsumfang](#funktionsumfang)
2. [Technik](#technik)
3. [Online stellen (Vercel)](#online-stellen-vercel) · [Installation](#installation) · [GitHub Codespaces](#im-browser-ansehen-github-codespaces)
4. [Testkonten](#testkonten)
5. [Tests](#tests)
6. [Projektstruktur](#projektstruktur)
7. [Workflow & Status](#workflow--status)
8. [Konfiguration](#konfiguration)
9. [Erweiterungspunkte](#erweiterungspunkte)

Weitere Dokumentation: [`docs/ARCHITEKTUR.md`](docs/ARCHITEKTUR.md) (Architektur, Sicherheitskonzept, getroffene Annahmen).

---

## Funktionsumfang

| Bereich | Funktionen |
|---|---|
| **Antragsteller** | „Meine Investitionen“ mit Statusübersicht · einfaches Antragsformular (5 Pflichtfelder, Foto/Angebot/Dokumente optional) · Entwürfe · visuelle Fortschrittsanzeige in 5 Schritten · „Nächster Schritt“ · Rückfragen beantworten · Dokumente nachreichen · vereinfachter Verlauf |
| **Technik / Medizintechnik / IT** | Arbeitsbereich mit Ansichten *Neu, Meine, In Bearbeitung, Offene Rückfragen, Zur Freigabe bereit, Alle* · Übernehmen / Zuweisen · alle Antragsdaten (Allgemein, Investition, Finanzierung, Kosten, Technik) · beliebig viele Angebote mit Dokument · 3-Angebote-Regel mit Begründungspflicht · manuelle Auswahl des bevorzugten Angebots · fachliche Empfehlung · PDF-Vorschau · Einreichung zur Freigabe mit Vollständigkeitsprüfung · stellvertretende Erfassung des Bestellstatus |
| **Klinikmanagement** | „Offene Freigaben“ · vollständige Antragsansicht mit Angeboten, Kosten, Empfehlung und eingebetteter PDF-Vorschau · **Freigeben / Zur Überarbeitung zurückgeben / Ablehnen** mit Bestätigungsdialog (Begründungspflicht bei Rückgabe/Ablehnung) · eine berechtigte Person genügt · Investitionsdashboard · Gesamtliste mit Filter |
| **Einkauf** | Nicht im Portal: Nach der Freigabe öffnen Klinikmanagement oder Technik / Medizintechnik / IT die E-Mail an den Einkauf (Investitionen.AEV@Asklepios.com) in Outlook und versenden sie selbst. Der Prozess endet bei „An Einkauf übermittelt“. |
| **Freigabe** | Freigabevermerk (Name, Funktion, Benutzerkennung, Datum/Uhrzeit, SHA-256-Prüfsumme) auf finaler PDF · Sperre gegen nachträgliche Änderungen · Integritätsprüfung bei jedem Aufruf |
| **E-Mail** | Zentraler E-Mail-Service mit Testmodus (nur Testempfänger) · Protokoll aller Versuche · fehlgeschlagene Versuche bleiben sichtbar und können wiederholt werden · Schutz gegen Doppelversand · „Kopie – keine neue Bestellung“ |
| **Kommunikation** | Chronologischer Nachrichtenbereich je Antrag · interne Kommentare (für Antragsteller unsichtbar) · In-App-Benachrichtigungen (Glocke im Kopfbereich) |
| **Administration** | Benutzer- und Rollenverwaltung (Kollegen per E-Mail einladen – Einladungs-E-Mail als Outlook-Datei, Rolle ändern, deaktivieren, Passwort zurücksetzen) · Selbstregistrierung nur mit @asklepios.com, immer als Antragsteller |
| **Zurückstellen** | Klinikmanagement stellt laufende Anträge zurück (keine Ablehnung, Begründung optional) und aktiviert sie jederzeit wieder; Technik und Antragsteller werden benachrichtigt |

Die Oberfläche ist vollständig deutschsprachig (Datum `TT.MM.JJJJ`, Beträge in Euro) und für Desktop, Tablet und Smartphone optimiert.

## Technik

| Komponente | Version |
|---|---|
| Next.js (App Router, Server Actions, Turbopack) | 16.5 |
| React | 19.3 |
| TypeScript | 5.9 |
| Tailwind CSS | 4.3 |
| PostgreSQL | 16 |
| Prisma ORM (mit `@prisma/adapter-pg`) | 7.10 |
| pdf-lib (PDF-Erzeugung) | 1.17 |
| Vitest | 5.1 |
| Node.js | ≥ 20.19 (getestet mit 22) |

## Online stellen (Vercel)

Betrieb unter fester Adresse (z. B. `investportal.vercel.app`) direkt aus diesem Repository, Datenbank über Neon,
Region Frankfurt. Schritt-für-Schritt-Anleitung ohne lokale Installation: [`docs/VERCEL.md`](docs/VERCEL.md).
Auf Vercel gilt automatisch: Dateien in der Datenbank, keine Testkonten, Selbstregistrierung an,
E-Mails nur im Protokoll, Uploads max. 4 MB.

---

## Im Browser ansehen (GitHub Codespaces)

Ohne lokale Installation: Auf der Repository-Seite **„Code“ → Reiter „Codespaces“ → „Create codespace on main“**.
Der Codespace richtet PostgreSQL, Pakete, Beispieldaten und Build automatisch ein (`.devcontainer/`, einige Minuten)
und startet die Anwendung. Danach im Reiter **„PORTS“** bei Port **3000** auf das Globus-Symbol klicken.
Details: [`.devcontainer/ANLEITUNG.md`](.devcontainer/ANLEITUNG.md). Nur Testdaten, E-Mails im Testmodus.

---

## Installation

### Voraussetzungen

- Node.js 22 (LTS) und npm
- PostgreSQL 16 – lokal installiert **oder** über Docker

### 1. Abhängigkeiten installieren

```bash
npm install
```

### 2. Datenbank starten (Docker)

```bash
docker compose up -d
```

Ohne Docker: eine lokale PostgreSQL-Instanz mit Benutzer/Datenbank `investportal` anlegen (siehe `docker-compose.yml` für die Werte).

### 3. Umgebungsvariablen

```bash
cp .env.example .env
```

Danach in `.env` mindestens `SESSION_SECRET` durch einen langen Zufallswert ersetzen, z. B.:

```bash
openssl rand -base64 48
```

### 4. Datenbank einrichten und Beispieldaten laden

```bash
npx prisma migrate deploy
```

```bash
npm run db:seed
```

### 5. Starten

```bash
npm run dev
```

Die Anwendung läuft unter <http://localhost:3000>.

Produktions-Build:

```bash
npm run build && npm start
```

## Testkonten

Alle Testkonten verwenden das Passwort aus `SEED_PASSWORD` (`.env`).

| E-Mail | Rolle | Hinweis |
|---|---|---|
| `admin@asklepios.test` | Antragsteller + Administrator | Benutzerverwaltung |
| `m.schulz@asklepios.test` | Antragstellerin | Kardiologie, mehrere Anträge inkl. Rückfrage |
| `k.yilmaz@asklepios.test` | Antragsteller | Zentral-OP |
| `t.berg@asklepios.test` | Technik / Medizintechnik | |
| `s.wagner@asklepios.test` | Technik / Medizintechnik | |
| `j.boehe@asklepios.test` | Klinikmanagement | Freigabeberechtigt |
| `d.krause@asklepios.test` | Klinikmanagement (Geschäftsführende Direktion) | Freigabeberechtigt |
| `einkauf@asklepios.test` | Einkauf | |

Die Beispieldaten enthalten Anträge in allen wesentlichen Status (Eingereicht, Angebotseinholung, Rückfrage offen,
Zur Freigabe, Freigegeben, Lieferung ausstehend, Abgeschlossen, Abgelehnt, Entwurf). Sie werden über die echte
Workflow-Logik erzeugt – Historie, Freigabevermerke und PDFs sind daher realistisch.

Die Domain `asklepios.test` ist eine reservierte Test-Domain; es werden keine echten Postfächer angeschrieben.

Datenbank vollständig zurücksetzen (löscht alle Daten!):

```bash
npm run db:reset
```

## Tests

```bash
npm test
```

- **Geschäftsregeln** (`tests/workflow.test.ts`, `tests/permissions.test.ts`, `tests/rules.test.ts`): Statusübergänge,
  unzulässige Wechsel, Rollenrechte, Sichtbarkeit, 3-Angebote-Regel, Freigabereife, Kostenberechnung,
  E-Mail-Testmodus, Idempotenz, Prüfsummen, PDF-Erzeugung.
- **Integrationstests** (`tests/integration.test.ts`): kompletter Workflow gegen eine echte PostgreSQL-Datenbank –
  Freigabe & Sperre, Doppelversand-Schutz, „Übermittelt ≠ Bestellt“, Rückfragen, veraltete Ansichten.
  Laufen nur, wenn `TEST_DATABASE_URL` auf eine **separate** Testdatenbank zeigt:

```bash
TEST_DATABASE_URL="postgresql://investportal:investportal@localhost:5432/investportal_test" npm test
```

(Die Testdatenbank vorher einmalig anlegen und mit `DATABASE_URL=<Test-URL> npx prisma migrate deploy` migrieren.)

Die GitHub-Action `.github/workflows/ci.yml` führt Typprüfung, alle Tests und den Build automatisch aus.

## Projektstruktur

```
prisma/
  schema.prisma          Datenmodell
  migrations/            Datenbankmigrationen
  seed.ts                Beispieldaten (über die Service-Schicht)
src/
  app/
    (app)/               Geschützte Seiten mit Navigation
      antraege/          Meine Investitionen, Neuer Antrag, Detailansicht, PDF-Vorschau
      technik/           Arbeitsbereich Technik
      freigaben/         Offene Freigaben (Klinikmanagement)
      uebersicht/        Investitionsdashboard
      einkauf/           Einkauf / Bestellstatus
      alle/              Gesamtliste mit Filter
      benachrichtigungen/, email-protokoll/, admin/benutzer/
      dokumente/[id]/    Dokumentenabruf mit Rechteprüfung
    actions/             Server Actions (Formular → Service)
    login/, registrieren/
  components/            UI-Bausteine, Layout, Antragskomponenten
  config/brand.ts        Name, Organisation, Logo-Dateien
  lib/
    workflow/            Statusdefinitionen & Workflow-Engine (rein, getestet)
    permissions.ts       Berechtigungsregeln (rein, getestet)
    rules.ts             Geschäftsregeln (rein, getestet)
    services/            Transaktionale Geschäftslogik mit Datenbank
    pdf/                 Modulare PDF-Erzeugung (Datenvertrag, Vorlagen, Signatur-Provider)
    mail/                E-Mail-Service, Testmodus-Routing, Transporte (Datei/SMTP/Graph)
    auth/                Sitzungen, Passwörter, Registrierung
    storage.ts           Dateiablage
  proxy.ts               Anmeldeschutz aller Seiten
tests/                   Vitest
docs/ARCHITEKTUR.md      Architektur, Sicherheit, Annahmen
```

## Workflow & Status

```
Entwurf → Eingereicht → In Bearbeitung ⇄ Rückfrage offen
                            ↓
                     Angebotseinholung → Zur Freigabe → Freigegeben → An Einkauf übermittelt (Ende im Portal)
                            ↑                 │   │                                              ↓
              Überarbeitung erforderlich ←────┘   └→ Abgelehnt                       Lieferung ausstehend
                                                                                              ↓
                                                                               Geliefert → Abgeschlossen
```

- Statuswechsel sind **ausschließlich über fachliche Aktionen** möglich (z. B. „Freigeben“, „E-Mail an Einkauf öffnen“).
  Die Workflow-Engine (`src/lib/workflow/transitions.ts`) prüft Rolle, Ausgangsstatus und Begründungspflicht;
  `src/lib/permissions.ts` prüft zusätzlich die Zuständigkeit (z. B. nur der verantwortliche Bearbeiter).
- Jeder Wechsel wird mit altem/neuem Status, Zeitpunkt, Benutzer und Kommentar gespeichert. Datenänderungen werden feldgenau protokolliert.
- Antragsteller sehen eine vereinfachte Darstellung in fünf Schritten.

## Konfiguration

Alle Einstellungen erfolgen über Umgebungsvariablen (siehe `.env.example`). Wichtig:

| Variable | Bedeutung |
|---|---|
| `SESSION_SECRET` | Schlüssel für Sitzungs-Cookies (≥ 32 Zeichen) – **niemals committen** |
| `ALLOWED_EMAIL_DOMAINS` | Erlaubte E-Mail-Domains für Anmeldung/Registrierung |
| `MAIL_MODE` | `test` (Standard): E-Mails nur an `MAIL_TEST_RECIPIENTS`; `live`: echte Empfänger |
| `MAIL_TRANSPORT` | `file` (Standard, `.eml` in `storage/outbox`), `smtp` oder `graph` (vorbereitet) |
| `EINKAUF_EMAIL` | Zieladresse des Einkaufs (Standard: Investitionen.AEV@Asklepios.com) |
| `STORAGE_DIR` | Ablage für Uploads, PDFs und E-Mail-Ausgang |
| `PDF_TEMPLATE` | PDF-Vorlage: `bedarfsmeldung` (Formular „Bedarfsmeldung / Investitionsanforderung“, Standard), `agh` (frühere AGH-Investitionsanforderung) oder `standard` |

**Corporate Design** nach dem Asklepios Design System: Petrol `#007377` (Primär), Magenta `#bb16a3` (Sekundär),
Hausschrift Inter. Farben zentral in `src/app/globals.css` (`@theme`, Tokens `brand-*`, `accent-*`, `ink-*` und Statusfarben).
**Logo:** freigegebene Original-Dateien in `public/brand/`, eingebunden über `src/config/brand.ts` – nicht verändern oder umfärben.

## Erweiterungspunkte

| Thema | Wo |
|---|---|
| Offizielle Asklepios-PDF-Vorlage | neue Vorlage in `src/lib/pdf/templates/`, in `src/lib/pdf/index.ts` registrieren |
| Elektronische Signatur (FES/QES) | `SignatureProvider` in `src/lib/pdf/signature.ts`, Feld `Approval.signatureMethod` |
| Outlook / Microsoft Graph | `graphTransport` in `src/lib/mail/transports.ts` |
| DMS / SharePoint | `src/lib/storage.ts` |

## Sicherheitshinweise zum Prototyp

- Keine Zugangsdaten im Repository; `.env` ist in `.gitignore`.
- Passwörter mit bcrypt (Kostenfaktor 12), Drosselung fehlgeschlagener Anmeldungen, HttpOnly-/SameSite-Cookies.
- Berechtigungen werden serverseitig bei jeder Datenabfrage, Aktion und jedem Dokumentenabruf geprüft.
- `npm audit` meldet derzeit Befunde in einer transitiven Abhängigkeit (`effect`) der **Prisma-CLI** (Entwicklungswerkzeug,
  nicht Teil der laufenden Anwendung). Nach Erscheinen eines Prisma-Updates aktualisieren.
- Vor einem Produktivbetrieb: Datenschutz-/Informationssicherheitsprüfung, Backup-Konzept,
  Virenscan für Uploads, Betrieb hinter HTTPS.
