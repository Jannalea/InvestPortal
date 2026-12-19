# CLAUDE.md – InvestPortal

Diese Datei übergibt den Kontext aus der ersten Entwicklungssitzung (Claude Code in der Cloud, 15.12.2026)
an künftige Sitzungen. Bitte zuerst lesen, dann `README.md` und `docs/ARCHITEKTUR.md`.

## Projekt in einem Satz

**InvestPortal – Digitales Investitionsmanagement der Asklepios Klinik Barmbek**: eine funktionsfähige Webanwendung
(kein Mockup), die den Investitionsprozess vom Wunsch einer Station bis zur Lieferung vollständig digital abbildet.

**Ausgangsproblem:** Investitionswünsche kamen per E-Mail/Telefon/Auftragssystem; Antragsteller wussten nicht, wo ihr
Antrag steht → viele Rückfragen bei Technik und Klinikmanagement; Prozess dauert Wochen bis Monate.

**Die drei Ziele:** (1) Transparenz über den Bearbeitungsstand, (2) weniger Verwaltungsaufwand durch digitalen Workflow,
(3) automatische Dokumentation aller Schritte.

**Oberster Grundsatz:** Das Portal darf **keine zusätzliche Excel-Liste** sein. Alle Schritte erfolgen in der Anwendung;
Freigabe, Rückfrage, Bestellung aktualisieren den Status automatisch; **keine doppelte Dateneingabe**.

## Arbeitsweise / Konventionen

- Gesamte Oberfläche **auf Deutsch**. Datum **TT.MM.JJJJ**, Beträge in **Euro** (Helfer in `src/lib/format.ts`). Zeitzone Europe/Berlin.
- Code-Kommentare und Fehlermeldungen ebenfalls auf Deutsch.
- **Ansprache: Du** (seit 16.12.2026, Wunsch der Nutzerin), „du/dein“ klein im Satz; Begrüßung nur mit Vornamen („Hallo Janna!“, `firstName()`). Ausnahme: der festgelegte Einkaufs-Mailtext („bitte beauftragen Sie …“) bleibt unverändert.
- **Keine Zugangsdaten/Secrets ins Repo.** `.env` ist ignoriert; neue Variablen immer in `.env.example` dokumentieren.
- Fehlende Informationen: nachvollziehbare Annahme treffen und in `docs/ARCHITEKTUR.md` (Abschnitt „Annahmen“) dokumentieren.
- **Offizielles Asklepios-Logo** (freigegeben, Original-Vektordateien aus dem Design System) unter `public/brand/` (`asklepios-logo.svg` für helle, `asklepios-logo-negativ.svg` für Petrol-Flächen), eingebunden über `src/config/brand.ts`. **Nicht verändern, nicht umfärben, nicht nachbauen.**
- Design nach **Asklepios Design System** (Artefakt „Asklepios Design System“ im claude.ai-Konto der Nutzerin, aus der offiziellen PowerPoint-Vorlage 2025): Primär **Petrol #007377**, Sekundär **Magenta #bb16a3** (sparsam, z. B. Handlungsbedarf), Hausschrift **Inter** (next/font), Statusfarben aus der Akzentreihe, **keine Verläufe**, Markenformen ohne Schatten, keine Emoji/Unicode-Glyphen als Icons (Lucide in Petrol). Weiß als Hauptfläche, dezente Grautöne, großzügige Abstände, Karten, abgerundete Buttons, dezente Schatten, klare Statusbadges, linke Navigation, responsiv (Desktop/Tablet/Smartphone). Farben **nur über Tokens** `brand-*` (Petrol), `accent-*` (Magenta), `ink-*`, `info/progress/success/warning/danger-*` aus `src/app/globals.css` (`@theme`) – dort zentral änderbar.
- Nach Änderungen: `npm run typecheck`, `npm test`, ggf. `npm run build`.

## Tech-Stack (bewusst gewählte Versionen)

Next.js 16.5 (App Router, Server Actions, Turbopack) · React 19.3 · TypeScript 5.9 · Tailwind CSS 4.3 ·
PostgreSQL 16 · Prisma 7.10 mit `@prisma/adapter-pg` · pdf-lib · nodemailer · jose (JWT-Sitzung) · bcryptjs · Vitest 5.

Besonderheiten, die man kennen muss:
- **Next 16:** Middleware heißt `src/proxy.ts` (Funktion `proxy`). `params`/`searchParams` sind Promises (`await params`). `cookies()` ist async.
- **Prisma 7:** Generator `prisma-client`, Ausgabe nach `src/generated/prisma` (nicht committet, entsteht bei `npm install` via `postinstall`). Verbindungs-URL steht in `prisma.config.ts`, nicht im Schema. Client nur über `src/lib/db.ts` (Driver-Adapter).
- **Tailwind 4:** Konfiguration in CSS (`@theme` in `globals.css`), keine `tailwind.config.js`.
- Server-Module importieren `server-only`. Deshalb läuft der Seed mit `tsx --conditions=react-server`, und Vitest hat einen Alias auf `tests/support/empty.ts`.
- `npm run db:reset` (`prisma migrate reset`) verweigert Prisma, wenn ein KI-Agent es auslöst – **nicht umgehen**, den Benutzer selbst ausführen lassen.

## Befehle

| Zweck | Befehl |
|---|---|
| Online-Betrieb | Vercel + Neon, Anleitung `docs/VERCEL.md` (Build: `scripts/vercel-build.sh`, Admin: `prisma/bootstrap.ts`) |
| Im Browser ohne Installation | GitHub Codespaces (`.devcontainer/`, Anleitung `.devcontainer/ANLEITUNG.md`) |
| Datenbank (Docker) | `docker compose up -d` |
| Abhängigkeiten | `npm install` |
| Migrationen anwenden | `npx prisma migrate deploy` |
| Neue Migration nach Schemaänderung | `npx prisma migrate dev --name <name>` |
| Beispieldaten | `npm run db:seed` (überspringt, wenn schon Benutzer existieren) |
| Entwicklung | `npm run dev` → http://localhost:3000 |
| Typprüfung / Tests / Build | `npm run typecheck` · `npm test` · `npm run build` |
| Integrationstests | `TEST_DATABASE_URL=<separate Test-DB> npm test` (ohne Variable werden sie übersprungen) |

Testkonten (Passwort = `SEED_PASSWORD` aus `.env`): `admin@`, `m.schulz@`, `k.yilmaz@` (Antragsteller),
`t.berg@`, `s.wagner@` (Technik), `j.boehe@` (Klinikmanagement), `d.krause@` (Geschäftsführende Direktion), `einkauf@` – alle `@asklepios.test`.

## Architektur (wo liegt was)

- `src/lib/workflow/transitions.ts` – **Workflow-Engine**: Aktionen (`SUBMIT`, `TAKE_OVER`, `ASK_QUESTION`, `APPROVE`, `CONFIRM_ORDER` …), erlaubte Rollen, Ausgangs- und Zielstatus, Begründungspflicht. Rein, getestet.
- `src/lib/workflow/status.ts` – Statuslabels, Farben, **vereinfachte Antragsteller-Sicht** (5 Schritte), welche Status editierbar/gesperrt sind.
- `src/lib/permissions.ts` – Sichtbarkeit und Zuständigkeit (z. B. nur verantwortlicher Bearbeiter; Klinikmanagement darf auch über eigene Anträge entscheiden). Rein, getestet.
- `src/lib/rules.ts` – Freigabereife, Summenberechnung (centgenau), 3-Angebote-Regel, Antragsnummer, Domainprüfung.
- `src/lib/services/requests.ts` – **alle schreibenden Operationen**, transaktional. Einzige Stelle für Statuswechsel: `transition()` (bedingtes Update auf Status + `version` gegen Race Conditions, schreibt `StatusChange`). Datenänderungen → `AuditLog` feldgenau.
- `src/lib/services/snapshot.ts` – fachlicher Datenstand für Freigabe-Hash, Summe, Mapping auf PDF-Daten.
- `src/lib/pdf/` – modular: `types.ts` (Datenvertrag inkl. `form` und `attachments`), **`templates/bedarfsmeldung.ts`** (Standard: Formular „Bedarfsmeldung / Investitionsanforderung“, Datenblatt KB Bau/Medizintechnik, mit pdf-lib nachgezeichnet, Logo als unveränderter Vektor aus `public/brand/asklepios-logo.svg`; zu lange Begründung → Anlage-Seite), `attachments.ts` (hängt das bevorzugte Angebot an – PDF seitenweise, Bilder als Seite, sonst Hinweisseite), `writer.ts` (Schreibhilfen), `templates/agh.ts` + `agh-investanforderung.pdf` (frühere AGH-Vorlage), `templates/standard.ts`, `index.ts` (Registry, `PDF_TEMPLATE`, Standard `bedarfsmeldung`), `signature.ts`.
- `src/lib/costs.ts` – Kostenmatrix (4 externe Zeilen × Eigenmittel / pauschale Fördermittel / Einzelförderung, JSON `costSplit`), leitet Zeilensummen und Finanzierungsarten ab.
- `src/lib/mail/` – `mailer.ts` (Protokoll `EmailLog`, Idempotenz, Retry), `routing.ts` (Testmodus), `transports.ts` (file/smtp/graph-Stub).
- `src/lib/auth/` – JWT-Cookie-Sitzung, bcrypt, Login-Drosselung, `providers.ts` (Domain-Whitelist, Selbstregistrierung). **Keine Entra ID** – jeder registriert sich selbst mit Passwort.
- `src/app/actions/` – Server Actions (parsen FormData, rufen Services, geben `ActionResult` zurück).
- `src/app/(app)/` – Seiten: `antraege` (Meine Investitionen + Alle/Fachabteilung, neu, Detail `[id]`, `[id]/pdf`, `[id]/einkauf-mail`, `[id]/bearbeiten`), `technik`, `freigaben`, `uebersicht` (Dashboard), `einkauf` (Bestellstatus), `alle` (Umleitung), `benachrichtigungen` (nur „Alle anzeigen“ – sonst Glocke im Kopfbereich, `NotificationBell`), `admin/benutzer`, `dokumente/[id]` (Download mit Rechteprüfung).
- `src/components/request/` – Bausteine der Detailansicht (Fortschritt, Daten/Formular, Kosten, Angebote, Nachrichten, Dokumente, Verlauf, Panels für Technik/Entscheidung/Einkauf).
- `prisma/schema.prisma` – Modelle `User`, `InvestmentRequest`, `CostPosition`, `Offer`, `Document`, `StatusChange`, `Comment`, `Approval`, `Notification`, `EmailLog`, `AuditLog`, `RequestCounter`.
- `src/lib/storage.ts` – Dateiablage `STORAGE_DRIVER` filesystem | database (Tabelle `StoredBlob`, Standard auf Vercel). Auf Vercel außerdem: Mail-Transport `log`, Uploads 4 MB. Selbstregistrierung überall an.
- `prisma/seed.ts` – erzeugt Beispieldaten **über die echte Service-Schicht** (9 Anträge in allen wichtigen Status).

## Fachliche Regeln (nicht brechen!)

**Rollen**
1. *Antragsteller* (jeder mit `@asklepios.com`, online fest): eigene Anträge anlegen/sehen, Status verfolgen, Dokumente hochladen, Rückfragen beantworten, Verlauf sehen. Sieht zusätzlich **die eingereichten Anträge seiner Fachabteilung** (`User.department`, vereinfachte Ansicht, nur lesend). **Keine internen Inhalte.**
2. *Technik / Medizintechnik / IT* (so überall beschriftet; ist zugleich Antragsteller): Anträge sehen, übernehmen, anderen zuweisen, Daten bearbeiten, Angebote, Kosten, Rückfragen, PDF, zur Freigabe einreichen. Jeder Antrag hat **einen verantwortlichen Bearbeiter**; nur dieser bearbeitet.
3. *Klinikmanagement* (Geschäftsführende Direktion oder Klinikmanagement): alles sehen, freigeben, zurückgeben, ablehnen, Dashboard. **Eine einzige berechtigte Person genügt** – keine zweite Unterschrift, **keine Betragsgrenzen**.
4. *Einkauf*: **nicht im Portal** (Stand 16.12.2026). Der Prozess endet bei **„An Einkauf übermittelt“**: Nach Freigabe öffnen KM oder Technik per Button die E-Mail an `Investitionen.AEV@Asklepios.com` (`EINKAUF_EMAIL`) als Outlook-Entwurf (`.eml` mit PDF, Route `antraege/[id]/einkauf-mail`), Text „Hallo Zusammen, bitte beauftragen Sie den angehängten Investitionsantrag.“, Betreff mit Antragsnummer. **Das Portal versendet nichts.** Erstes Öffnen setzt den Status (`markSentToPurchasing`), erneutes Öffnen ändert nichts. Rolle EINKAUF nur noch für Altkonten.
- **Administratoren** (`User.isAdmin`, derzeit nur Janna Böhe) haben die Rechte **aller** Rollen (`src/lib/roles.ts`: `hasRole`, `effectiveRoles`) und verwalten Benutzer/Rollen. Selbstregistrierte Konten sind immer Antragsteller; nur Administratoren ändern Rollen.
- **Einladungen** (`src/app/actions/invite.ts`, `src/lib/invite/`): Admin gibt E-Mail + Rolle ein → Konto ohne Passwort, Token (nur SHA-256 gespeichert, 14 Tage, einmalig) → nur Button „Im E-Mail-Programm öffnen“ (`mailto:`), **kein automatischer Versand** → `/einladung/[token]` vergibt Passwort. Token nie ins `EmailLog` schreiben.
- **Benutzer löschen** (Admin, `src/lib/services/users.ts`): ohne Bezug physisch, sonst anonymisiert + `deletedAt` (Name bleibt). Nicht sich selbst; offene Zuständigkeiten vorher umverteilen.
- **Dokumente löschen** (`deleteDocument`, `canDeleteDocument`): vor „Zur Freigabe“; eigene Uploads bzw. Bearbeiter alle; nie ANTRAG_FINAL/Angebotsdokumente; Audit `DOKUMENT_GELOESCHT`.
- **Fachabteilungen**: feste Liste `src/config/departments.ts` (Dropdown `DepartmentInput`), Server prüft (`departmentFromForm`). Nur die drei vorgegebenen Gruppen (Fachabteilungen, Normalstationen, Intensiv- und Überwachungsbereiche), alle übrigen Einträge einzeln – **keine eigenen Gruppen erfinden**.
- **Übersicht**: „Alle Anträge“ steht unter den eigenen Anträgen auf `/antraege` (#alle) – Staff alles, sonst eigene Fachabteilung; Filter Suche/Status-Gruppe/Fachbereich. Kein Menüpunkt „Alle Anträge“, kein „E-Mail-Protokoll“.
- **Statusanzeige** überall vereinfacht (`toApplicantView`, `STATUS_GROUPS` in `status.ts`).
- **Zurückstellen** (`DEFER`/`REACTIVATE`, Status `ZURUECKGESTELLT`, Feld `statusBeforeHold`): nur Klinikmanagement, Begründung optional, **keine Ablehnung**; Technik + Antragsteller werden benachrichtigt; Wieder aktivieren → Status vor dem Zurückstellen.
- **Fachbereich** je Antrag: Medizintechnik, Betriebstechnik oder IT (Pflichtauswahl beim Anlegen, Technik kann ändern). Listen `/technik`, „Alle Anträge“ auf `/antraege` und Dashboard filtern danach (`?fachbereich=`).
- Arbeitsbereich in der Navigation nur für Klinikmanagement (Offene Freigaben) und Technik (zu bearbeitende Anträge); „Neue Investition“ nur als Button auf der Startseite.

**Antragsformular (Antragsteller)** – bewusst einfach. Pflicht: Geräteart, (Fach-)Abteilung (automatisch), Begründung, Dringlichkeit, Stückzahl (`quantity`). Geschätzter **Nettopreis pro Stück** (`estimatedPrice`) ist seit 18.12.2026 **für niemanden Pflicht** (auch nicht für die Technik vor „Zur Freigabe“); der Servity-Hinweis steht immer unter dem Feld. **Investitionen erst ab 1.000 € netto pro Stück** (`MIN_INVESTMENT`, `SERVITY_HINT`, `minimumInvestmentIssue` in `rules.ts`): darunter gesperrt mit Hinweis „Antrag im Servity stellen“ – nur wenn ein Preis angegeben ist, beim Einreichen (Client + Server) und vor „Zur Freigabe“ (Stückpreis, nicht die Gesamtsumme). Optional: Beschreibung, Kostenstelle, Telefon, Wunschliefertermin, Foto, Angebot, Dokumente. Name/E-Mail aus dem Konto. **Keine PSP-Elemente/Finanzierung für Antragsteller.**

**Bedarfsmeldung / Investitionsanforderung (Stand 16.12.2026, ersetzt das AGH-Formular):** Formular und PDF folgen exakt dem Formular „Bedarfsmeldung / Investitionsanforderung“ (Datenblatt KB Bau/Medizintechnik, Vorlage nur als Screenshot – Beispielwerte wie „Hahn Elektrotechnik“ nicht übernehmen). Kopf: Logo, Titel, Ansprechpartner (= Fachbereich), Geltungsbereich „Alle Kliniken“. *Anfordernde Stelle / Standort des Gerätes:* Klinik / Standort (Klinik, Fachabteilung, Standort), Datum, Anforderer, Kostenstelle, Telefon, PSP-Element, CAFM-Auftragsnr. (`internalOrderNumber`), Anlieferung (`deliveryPoint`), Investplan-Nr. *Angefordertes Gerät:* Geräteart (`title`), Lieferant/Hersteller (bevorzugtes Angebot + `manufacturer`), Begründung; Ersatzbeschaffung für Gerätenummer (`replacedDeviceNumber`) / Zusätzliches Gerät: Neu, Erweiterung eines vorhandenen Systems (`investmentType`); nein/ja: IT Anbindung (+ `itTicketNumber`), Bildübertragung, Abstimmung Aufbereitung (`reprocessingCoordinationRequired`), Abstimmung MPE (`mpeCoordinationRequired`); Angebotsnummer Gerät (bevorzugtes Angebot). *Kosten:* Matrix `costSplit` (Investitionsgut, IT-Anbindung/Planungs-/Vergabeleistung extern × Eigenmittel/pauschale Fördermittel/Einzelförderung), Summe, Investitionssumme gesamt, interne Leistungen (`costInternalProject/It/Planning`), Gesamtsumme AEL-Konzern (= nur Summe der internen Leistungen, **nicht** + Investitionssumme). *Freigabe der Geräteauswahl:* Standort/Zentrale (`deviceSelectionSite/Central`). *Klinik-GF/GD: Freigabe zur Beschaffung* (Direktkauf-Text fest): Datum + **Unterschriftsbild der freigebenden Klinikleitung** automatisch bei Freigabe. **Das bevorzugte Angebot wird an die PDF angehängt** (ein Dokument zur Unterschrift und zum Versand). AGH-Felder (`checkingDepartment` … `controllingEditor`) bleiben in der DB, werden aber nicht mehr angezeigt. Empfehlung (optional) und < 3-Angebote-Begründung stehen intern darunter. „Zur Freigabe einreichen“ gibt es zusätzlich unten unter Formular und Angeboten (`SubmitForApprovalFooter`).
- **Kostenstelle** (`src/config/costCenters.ts`, 203 Einträge, Liste der Nutzerin vom 18.12.2026): Bezeichnung per Suchfeld wählen (`CostCenterField` in `src/components/ui/CatalogFields.tsx`), die Nummer wird automatisch übernommen (nur lesbar) und als `costCenter` gespeichert. Antragsteller optional, Technik Pflicht und änderbar; die Klinikleitung kann sie im Freigabedialog noch ändern. Server lässt nur Listennummern oder den unveränderten Altwert zu.
- **PSP-Element** (`src/config/pspElements.ts`, nur Elemente auf `-1-1`/`-2-2`): Projekt (`pspProject`, Bezeichnung hinter den Sternen) per Suchfeld, PSP-Element (Nummer hinter „PSP“) wird eingetragen; beide Felder frei bearbeitbar (`PspField`). Technik; die Klinikleitung kann sie im Freigabedialog noch ändern.
- **Fachabteilung im Antrag:** Antragsteller automatisch aus dem Konto (nicht änderbar); Technik/KM/Admin wählen aus der Liste.
- **Unterschrift** (`/unterschrift`, `src/lib/services/signature.ts`): Klinikleitung lädt PNG/JPG (≤ 1 MB) hoch; nur die Person selbst sieht/ersetzt/entfernt sie; eingesetzt nur bei ihrer eigenen Freigabe, SHA-256 in `Approval.signatureImageSha256`. **Ausdrücklicher Wunsch der Nutzerin (17.12.2026)** – ersetzt die frühere Vorgabe „keine Unterschriftsgrafik“; es bleibt keine qualifizierte elektronische Signatur.

**Technik-Daten (intern, zusätzlich):** Allgemein (Klinik, Abteilung, Kostenstelle, Anforderer, Telefon, Datum, interne Auftragsnr.), Investition (Bezeichnung, Beschreibung, Begründung, Ersatz/Neu/Erweiterung, Standort, Anlieferstelle), Finanzierung (Eigenmittel, pauschale Fördermittel, Einzelförderung, PSP-Element, Investplan-Nr.), Kosten (Investitionsgut, ext. IT-Anbindung, ext. Planung, ext. Vergabe, weitere Positionen, **Gesamtsumme immer berechnet**), Technik (IT-Anbindung, Bildübertragung, Abstimmung Fachbereiche, Hersteller; Lieferant/Angebotsnr. kommen aus dem bevorzugten Angebot).

**Angebote:** mehrere je Antrag (Lieferant, Nr., Preis, Datum, Dokument). **3 Vergleichsangebote erst ab 5.000 € Angebotspreis der Firma netto** (nur der reine Angebotspreis, nicht IT-Anbindung o. Ä.; maßgeblich das bevorzugte Angebot, solange keins gewählt ist das höchste – `THREE_OFFERS_FROM`, `offerBasisPrice`, `threeOffersRequired`), sonst **Begründung Pflicht**; darunter genügt ein Angebot. Je Angebot wählt die Technik, ob der Preis **netto oder brutto** ist (`Offer.priceIsGross`, auch nachträglich umschaltbar); für Grenze und Preisvergleich werden Bruttopreise mit 19 % MwSt. auf netto zurückgerechnet (`offerNetPrice`, `VAT_RATE`). Bevorzugtes Angebot **manuell** – das System wählt **nie automatisch das günstigste**. Fachliche Empfehlung **optional** (seit 16.12.2026 kein Pflichtfeld mehr).

**Freigabe:** Bestätigungsdialog mit Box „Kontierung prüfen“ (Kostenstelle Pflicht + Projekt/PSP-Element, vorbelegt; `ApprovalAccounting` in `approve()`; Änderungen in derselben Transaktion gespeichert, Audit `DATEN_GEAENDERT` mit Hinweis „bei der Freigabe durch die Klinikleitung“, fließen in Hash und finale PDF ein, seit 19.12.2026) → Name, Benutzerkennung, Datum/Uhrzeit speichern, Status „Freigegeben“, finale PDF, Schutz gegen unbemerkte Änderungen (Sperre + SHA-256-Hash), nächster Schritt angestoßen. Im Formular „Klinik-GF/GD: Freigabe zur Beschaffung“ Datum + hinterlegtes Unterschriftsbild (ohne Bild „gez. Name“); **kein sichtbarer Portal-Vermerk** auf dem PDF (weder Vorschau- noch Freigabehinweis, Wunsch der Nutzerin) – Benutzerkennung, Zeitpunkt und Prüfsumme stehen im `Approval`-Datensatz und in den PDF-Metadaten (Stichwörter) – **keine qualifizierte elektronische Signatur**; Architektur für spätere Signaturlösung vorbereitet. Rückgabe/Ablehnung: **Begründung Pflicht**; Rückgabe → Technik benachrichtigt, Status „Überarbeitung erforderlich“; Ablehnung → Antragsteller informiert.

**Einkauf/E-Mail:** Nach Freigabe wird die E-Mail an den Einkauf als Outlook-Entwurf geöffnet und **von der Person selbst versendet** (siehe Rolle 4). Erneutes Öffnen ändert keinen Status (keine Doppelbestellung durch das Portal). Der zentrale E-Mail-Service (`src/lib/mail/`, Testmodus nur an Testempfänger) bleibt für spätere Benachrichtigungen bestehen.

**Status (intern):** Entwurf, Eingereicht, In Bearbeitung, Rückfrage offen, Angebotseinholung, Zur Freigabe, Überarbeitung erforderlich, Freigegeben, Abgelehnt, Zurückgestellt, An Einkauf übermittelt, Bestellt, Lieferung ausstehend, Geliefert, Abgeschlossen. Antragsteller sehen eine vereinfachte Darstellung (Eingereicht → In Bearbeitung durch die Technik → Freigabe durch die Klinikleitung → Bestellung durch den Einkauf → Lieferung durch die Firma). Jede Änderung mit altem/neuem Status, Zeitpunkt, Benutzer, Kommentar. Unzulässige Wechsel verhindern.

**Kommunikation:** chronologischer Nachrichtenbereich je Antrag (Verfasser, Datum, Uhrzeit, Nachricht); **interne Kommentare** nur für Fachpersonal.

## Stand am 15.12.2026

Umgesetzt und geprüft:
- Alle oben genannten Funktionen inkl. Dashboard, E-Mail-Protokoll, Benachrichtigungen (in der App), Benutzerverwaltung, Registrierung (nur Domain-Whitelist, Rolle Antragsteller).
- 73 Tests grün (Geschäftsregeln + Integrationstests gegen PostgreSQL). Typprüfung und Production-Build fehlerfrei.
- E2E-Durchlauf mit Playwright über alle Rollen erfolgreich (Antrag → Übernahme → 3 Angebote → Freigabe → Einkauf → Bestellung), Screenshots Desktop/Mobil geprüft.
- CI-Workflow `.github/workflows/ci.yml` (Typecheck, Tests, Build mit Postgres-Service).

Wichtige Annahmen (vollständig in `docs/ARCHITEKTUR.md`): Antragsnummer `INV-JJJJ-NNNN` (auch für Entwürfe vergeben); erste Antragsteller-Antwort beendet die Rückfrage automatisch; erstes Angebot setzt „Angebotseinholung“; Ablehnung ist endgültig; Klinikmanagement darf über eigene Anträge entscheiden (sonst niemand); Abschluss durch Technik nach Lieferung; Uploads max. 15 MB, Technik-Uploads intern; Testdomain `asklepios.test`.

## Offene Punkte / mögliche nächste Schritte

- Projekt liegt im privaten GitHub-Repository `Jannalea/InvestPortal`; Online-Betrieb über Vercel vorbereitet (`docs/VERCEL.md`).
- Vercel: Login-Drosselung ist je Serverless-Instanz (In-Memory); Gesamtgröße eines Formulars max. 4,5 MB.
- Asklepios-CI umgesetzt (Farben, Schrift, freigegebenes Logo). Screenshots: `vorschau/ci/`. PDF-Antrag mit Logo (Formular Bedarfsmeldung).
- Benachrichtigungen: Glocke im Kopfbereich (Desktop-Kopfleiste + mobile Kopfzeile), kein Menüpunkt mehr.
- Outlook/Microsoft-Graph-Transport (`graphTransport`), E-Mail-Benachrichtigungen an Antragsteller/Technik (Empfängerregeln abstimmen).
- Elektronische Signatur (FES/QES) über `SignatureProvider`.
- Vor Produktivbetrieb: Datenschutz-/IT-Sicherheitsprüfung, HTTPS, Backups, Virenscan für Uploads, Login-Drosselung prozessübergreifend (derzeit In-Memory).
- `npm audit`: Befunde nur in transitiver Abhängigkeit `effect` der Prisma-CLI (Dev-Tool) – bei Prisma-Update erneut prüfen.
- In Headless-Chromium erscheinen Datumsfelder als mm/dd/yyyy (Browsersprache); in deutschen Browsern TT.MM.JJJJ.
