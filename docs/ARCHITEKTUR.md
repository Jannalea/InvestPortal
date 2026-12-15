# Architektur, Sicherheitskonzept und Annahmen

## 1. Schichten

```
Browser
  │  Formulare (Server Actions), Links
  ▼
src/app/            Seiten (Server Components) + Server Actions
  │  ruft nur Services auf, keine direkte Statuslogik
  ▼
src/lib/services/   Transaktionale Geschäftslogik (Prisma-Transaktionen)
  │  nutzt:
  ├─ lib/workflow/      Workflow-Engine: welche Aktion → welcher Status (rein)
  ├─ lib/permissions.ts Rollen- und Zuständigkeitsregeln (rein)
  ├─ lib/rules.ts       Freigabereife, Summen, 3-Angebote-Regel (rein)
  ├─ lib/pdf/           PDF-Erzeugung (Datenvertrag → Vorlage → Signatur-Provider)
  ├─ lib/mail/          E-Mail-Service (Protokoll, Testmodus, Idempotenz)
  └─ lib/storage.ts     Dateiablage
  ▼
PostgreSQL (Prisma 7, Driver Adapter pg)
```

Die fachlichen Regeln liegen in **reinen Funktionen ohne Datenbankzugriff** und sind vollständig unit-getestet.
Die Service-Schicht kombiniert diese Regeln mit Transaktionen und wird durch Integrationstests abgesichert.

## 2. Zentrale Designentscheidungen

| Anforderung | Umsetzung |
|---|---|
| Status nur durch berechtigte Aktionen | Einzige Funktion `transition()` in `services/requests.ts`; prüft Rolle, Status, Zuständigkeit, Begründung. Bedingtes Update (`WHERE status = alt AND version = v`) verhindert Race Conditions. |
| Automatische Dokumentation | Jede Statusänderung → `StatusChange`; jede Datenänderung → `AuditLog` mit feldgenauem Vorher/Nachher; Uploads, Angebote, E-Mails ebenfalls protokolliert. |
| Keine doppelte Dateneingabe | Antragsteller-Daten werden von der Technik im selben Datensatz ergänzt; PDF, E-Mail an den Einkauf und Dashboard werden ausschließlich aus dem Datenbestand erzeugt. Lieferant ergibt sich aus dem bevorzugten Angebot, die Gesamtsumme wird berechnet. |
| Schutz nach Freigabe | Ab „Zur Freigabe“ sind Antragsdaten schreibgeschützt. Bei der Freigabe wird ein SHA-256-Hash über den fachlichen Datenstand gespeichert (`Approval.dataHash`) und auf der PDF ausgewiesen; die Detailansicht prüft bei jedem Aufruf, ob der aktuelle Stand noch übereinstimmt. Die finale PDF wird mit eigenem Hash (`Document.sha256`) abgelegt. |
| Parallele Bearbeitung | Optimistische Sperre über `InvestmentRequest.version`; Freigabe nur, wenn der geprüfte Stand noch aktuell ist. |
| Übermittelt ≠ Bestellt | Zwei getrennte Status und Aktionen. Die E-Mail an den Einkauf setzt nur „An Einkauf übermittelt“. |
| Kein Doppelversand | Eindeutiger Idempotenzschlüssel je Freigabe (`einkauf:<antrag>:<freigabe>`, Unique-Index). Ein erneuter Versand ist nur als ausdrücklich gekennzeichnete „KOPIE – KEINE NEUE BESTELLUNG“ möglich und ändert keinen Status. Fehlgeschlagene Versuche bleiben mit Fehlermeldung und Versuchszähler sichtbar. |
| Testmodus E-Mail | `MAIL_MODE=test` leitet jede Nachricht an `MAIL_TEST_RECIPIENTS` um (Betreff `[TEST]`, ursprüngliche Empfänger im Text und im Protokoll). Ohne Testempfänger wird der Versand blockiert. |
| Freigabevermerk statt Signatur | Text-Vermerk (Name, Funktion, Benutzerkennung, Zeitpunkt, Prüfsumme) mit ausdrücklichem Hinweis „keine qualifizierte elektronische Signatur“. Keine Unterschriftsgrafik. Austauschbar über `SignatureProvider`. |
| Einkauf optional | Technik darf Bestellung, Liefertermin und Lieferung stellvertretend erfassen; dies wird als solches gekennzeichnet (`orderRecordedByTechnik`) und protokolliert. |

## 3. Berechtigungsmatrix (Kurzfassung)

| | Antragsteller | Technik | Klinikmanagement | Einkauf |
|---|---|---|---|---|
| Eigene Anträge sehen | ✔ | ✔ | ✔ | ✔ |
| Fremde Anträge sehen | – | ✔ (keine Entwürfe) | ✔ (keine Entwürfe) | nur ab „Freigegeben“ |
| Interne Kommentare/Dokumente | – | ✔ | ✔ | ✔ |
| Antragsdaten bearbeiten | eigener Entwurf | nur als verantwortlicher Bearbeiter, bis „Zur Freigabe“ | – | – |
| Rückfrage beantworten | nur eigener Antrag | – | – | – |
| Freigeben / Zurückgeben / Ablehnen | – | – | ✔ (nicht über eigene Anträge) | – |
| An Einkauf übermitteln | – | ✔ | ✔ | – |
| Bestellung / Lieferung | – | ✔ (stellvertretend) | – | ✔ |

Jede Prüfung erfolgt serverseitig; die Oberfläche blendet nur zusätzlich aus.

## 4. Getroffene Annahmen (Prototyp)

1. **Antragsnummer** im Format `INV-JJJJ-NNNN`, fortlaufend je Kalenderjahr; sie wird beim Anlegen vergeben (auch für Entwürfe, damit diese referenzierbar sind).
2. **Entwürfe**: Antragsteller können einen Antrag als Entwurf speichern; Entwürfe sind nur für sie selbst sichtbar.
3. **Rückfragen** stellt die Technik. Die erste Antwort des Antragstellers beendet die Rückfrage automatisch und setzt den vorherigen Status wieder ein.
4. **Erstes Angebot** setzt einen Antrag automatisch von „In Bearbeitung“ auf „Angebotseinholung“ (Status spiegelt die tatsächliche Arbeit wider, ohne zusätzlichen Klick).
5. **Freigabereife**: Kostenstelle, Art der Investition, mind. eine Finanzierungsart, Summe > 0 €, mind. ein Angebot, bei < 3 Angeboten eine Begründung, ein manuell gewähltes bevorzugtes Angebot und eine fachliche Empfehlung. PSP-Element und Investplan-Nummer sind optional, da sie nicht in jedem Fall vorliegen.
6. **Kosten** werden brutto erfasst. Die Gesamtsumme ist immer berechnet, nie manuell editierbar.
7. **Vier-Augen-Aspekt**: Klinikmanagement kann nicht über eigene Anträge entscheiden. Darüber hinaus genügt – wie gefordert – eine Person.
8. **Ablehnung** ist endgültig. Eine erneute Beantragung erfolgt als neuer Antrag. Nach „Zur Überarbeitung zurückgeben“ kann die Technik den Antrag ändern und erneut einreichen.
9. **Bestätigung „Abgeschlossen“** erfolgt durch den verantwortlichen Technik-Bearbeiter nach der Lieferung (z. B. nach Inbetriebnahme).
10. **Benachrichtigungen** erfolgen im Prototyp in der Anwendung (Glocke/Badge). Der E-Mail-Service ist zentral vorhanden und kann für Benachrichtigungs-E-Mails genutzt werden, sobald Empfängerregeln abgestimmt sind.
11. **Registrierung** ist für berechtigte Domains offen und vergibt immer die Rolle Antragsteller; erweiterte Rollen vergibt nur ein Administrator. Mit Entra ID entfällt die Registrierung.
12. **Dateiuploads**: PDF, Bilder, Office-Dokumente bis 15 MB. Dokumente, die die Technik hochlädt (z. B. Angebote), sind intern.
13. **Zeitzone** für Anzeige und PDF: Europe/Berlin.
14. **Testdomain** `asklepios.test` für alle Testkonten, damit niemals echte Postfächer betroffen sind.
15. **Online-Betrieb auf Vercel** (`docs/VERCEL.md`): Dateien liegen dort in PostgreSQL (`StoredBlob`), weil das Dateisystem nur lesbar ist; Uploads max. 4 MB je Datei (Vercel-Grenze 4,5 MB je Anfrage). E-Mails werden nur protokolliert (Transport `log`), Testempfänger ohne Angabe = `ADMIN_EMAIL`. Selbstregistrierung ist aus, weil ohne E-Mail-Bestätigung sonst fremde Adressen registriert werden könnten; Konten legt der Administrator an. Erlaubte Domain ohne Angabe: `asklepios.com`.
16. **Erster Administrator** wird beim Deployment aus `ADMIN_EMAIL`/`ADMIN_NAME`/`ADMIN_PASSWORD` angelegt (Rolle Klinikmanagement + Administrator), bestehende Konten werden nie überschrieben.
17. **Corporate Design**: Farben, Schrift und Gestaltungsregeln stammen aus dem „Asklepios Design System“ (abgeleitet aus der offiziellen PowerPoint-Vorlage 2025). Statusfarben sind aus der Akzentreihe abgeleitet (Navy = Info, Violett = in Arbeit, Gold = Warnung, Pink = Ablehnung, Grün = erledigt). Das Logo stammt als unveränderte Original-Vektordatei aus dem Design System; die Nutzerin hat die Freigabe am 15.12.2026 bestätigt.
