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
| Freigeben / Zurückgeben / Ablehnen | – | – | ✔ (auch über eigene Anträge), Zurückstellen / Wieder aktivieren | – |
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
7. **Eigene Anträge**: Das Klinikmanagement darf auch über eigene Anträge entscheiden (ausdrücklicher Wunsch der Fachseite, 15.12.2026); andere Rollen entscheiden ohnehin nicht. Es genügt – wie gefordert – eine Person.
8. **Ablehnung** ist endgültig. Eine erneute Beantragung erfolgt als neuer Antrag. Nach „Zur Überarbeitung zurückgeben“ kann die Technik den Antrag ändern und erneut einreichen.
9. **Bestätigung „Abgeschlossen“** erfolgt durch den verantwortlichen Technik-Bearbeiter nach der Lieferung (z. B. nach Inbetriebnahme).
10. **Benachrichtigungen** erfolgen im Prototyp in der Anwendung (Glocke/Badge). Der E-Mail-Service ist zentral vorhanden und kann für Benachrichtigungs-E-Mails genutzt werden, sobald Empfängerregeln abgestimmt sind.
11. **Registrierung** ist für berechtigte Domains offen und vergibt immer die Rolle Antragsteller; erweiterte Rollen vergibt nur ein Administrator. Eine Anmeldung über Microsoft Entra ID ist nicht vorgesehen; jede Person registriert sich selbst und vergibt ein Passwort.
12. **Dateiuploads**: PDF, Bilder, Office-Dokumente bis 15 MB. Dokumente, die die Technik hochlädt (z. B. Angebote), sind intern.
13. **Zeitzone** für Anzeige und PDF: Europe/Berlin.
14. **Testdomain** `asklepios.test` für alle Testkonten, damit niemals echte Postfächer betroffen sind.
15. **Online-Betrieb auf Vercel** (`docs/VERCEL.md`): Dateien liegen dort in PostgreSQL (`StoredBlob`), weil das Dateisystem nur lesbar ist; Uploads max. 4 MB je Datei (Vercel-Grenze 4,5 MB je Anfrage). E-Mails werden nur protokolliert (Transport `log`), Testempfänger ohne Angabe = `ADMIN_EMAIL`. Selbstregistrierung ist wie lokal eingeschaltet (Wunsch der Fachseite; abschaltbar mit `REGISTRATION_ENABLED=false`). Da es keine E-Mail-Bestätigung gibt, erhält jedes selbst registrierte Konto nur die Rolle Antragsteller und sieht nur eigene Anträge. Erlaubte Domain ohne Angabe: `asklepios.com`.
16. **Erster Administrator** wird beim Deployment aus `ADMIN_EMAIL`/`ADMIN_NAME`/`ADMIN_PASSWORD` angelegt (Rolle Klinikmanagement + Administrator), bestehende Konten werden nie überschrieben.
17. **Corporate Design**: Farben, Schrift und Gestaltungsregeln stammen aus dem „Asklepios Design System“ (abgeleitet aus der offiziellen PowerPoint-Vorlage 2025). Statusfarben sind aus der Akzentreihe abgeleitet (Navy = Info, Violett = in Arbeit, Gold = Warnung, Pink = Ablehnung, Grün = erledigt). Das Logo stammt als unveränderte Original-Vektordatei aus dem Design System; die Nutzerin hat die Freigabe am 15.12.2026 bestätigt.
18. **Administrator = alle Rechte**: Ein Konto mit `isAdmin` hat zusätzlich zu seiner Rolle die Rechte aller Rollen (Technik, Klinikmanagement, Einkauf). Fremde Entwürfe bleiben auch für Administratoren unsichtbar.
19. **Fachbereich**: Jeder Antrag gehört zu Medizintechnik, Betriebstechnik oder IT. Bestehende Anträge wurden bei der Migration Medizintechnik zugeordnet. Die Technik-Rolle sieht alle drei Fachbereiche und filtert; eine Rechtetrennung je Fachbereich gibt es (noch) nicht. Der Fachbereich ist nicht Teil des Freigabe-Hashes, damit bestehende Freigaben gültig bleiben.
20. **Dashboard-Filter**: „Fördermittel“ umfasst pauschale Fördermittel und Einzelförderung. Die Filter wirken auf die Freigaben des laufenden Kalenderjahres (Kachel, Diagramme, Liste).
21. **Nur @asklepios.com**: Online (Vercel) sind ausschließlich `@asklepios.com`-Adressen zugelassen (fest im Code, `ALLOWED_EMAIL_DOMAINS` wird dort ignoriert). Lokal bleibt die Testdomain `asklepios.test` für Beispieldaten nutzbar.
22. **Einladungen**: Der Administrator legt Konten nur noch per Einladung an (E-Mail + Rolle, optional Name/Fachabteilung/Funktion). Ohne Outlook-/SMTP-Anbindung wird die E-Mail als `.eml`-Datei bereitgestellt, die Outlook als versandfertigen Entwurf öffnet. Der Einladungslink wird weder gespeichert (nur Hash) noch im E-Mail-Protokoll abgelegt, damit niemand mit Zugriff auf das Protokoll fremde Konten aktivieren kann. Eine neue Einladung macht den alten Link ungültig.
23. **Fachabteilung**: Maßgeblich ist die Fachabteilung im Benutzerkonto (Pflicht bei Registrierung und Einladungsannahme, vom Administrator änderbar; Vergleich ohne Groß-/Kleinschreibung). Kollegen sehen eingereichte Anträge ihrer Fachabteilung nur lesend in der vereinfachten Ansicht – Nachrichten, Uploads und Antworten auf Rückfragen bleiben der antragstellenden Person vorbehalten; Entwürfe bleiben privat.
24. **Zurückstellen**: Möglich in allen laufenden Status vor der Entscheidung (Eingereicht bis Zur Freigabe), nicht nach Freigabe. Die Technik kann zurückgestellte Anträge nicht bearbeiten; der Bearbeiter bleibt zugeordnet. „Wieder aktivieren“ stellt den vorherigen Status wieder her. Die Begründung (optional) wird als Nachricht für den Antragsteller dokumentiert.
25. **Technik / Medizintechnik / IT** ist die Bezeichnung der Rolle Technik (umfasst auch Betriebstechnik). Technik-Mitarbeitende können selbst Anträge stellen und diese anschließend selbst übernehmen und bearbeiten.
26. **Hinweis zum Portalzweck** (keine jährliche Investitionsplanung, Einreichung ≠ Genehmigung) steht auf „Meine Investitionen“ und im Antragsformular.
27. **Prozessende „An Einkauf übermittelt“**: Der Einkauf ist (vorerst) nicht im Portal. Nach der Freigabe öffnen Klinikmanagement oder Technik / Medizintechnik / IT die E-Mail an `Investitionen.AEV@Asklepios.com` (änderbar über `EINKAUF_EMAIL`) als Outlook-Entwurf (`.eml` mit freigegebener PDF im Anhang, `X-Unsent: 1`). Betreff: `Investitionsantrag <Nr.> – <Bezeichnung> (<Abteilung>)` – durch die Antragsnummer eindeutig. Das Portal versendet nichts; der Status wechselt beim ersten Öffnen auf „An Einkauf übermittelt“ (Annahme: Öffnen = Übermittlung, da der Versand außerhalb des Portals nicht feststellbar ist). Erneutes Öffnen ändert nichts. Die Status Bestellt/Lieferung/Geliefert/Abgeschlossen bleiben im Datenmodell (Altdaten), werden aber nicht mehr angeboten und wie „An Einkauf übermittelt“ dargestellt.
28. **Schlanke Statusanzeige**: Überall werden die vereinfachten Status gezeigt (Eingereicht, In Bearbeitung, Rückfrage offen, Zur Freigabe, Freigegeben, An Einkauf übermittelt, Zurückgestellt, Abgelehnt); Filter nutzen diese Gruppen (`STATUS_GROUPS`). Der detaillierte interne Status ist weiterhin im Verlauf sichtbar.
29. **„Alle Anträge“** ist Teil von „Meine Investitionen“: Administration, Klinikmanagement und Technik / Medizintechnik / IT sehen dort alle eingereichten Anträge, alle anderen die ihrer Fachabteilung (ohne eigene). `/alle` leitet dorthin um. Die Seite „E-Mail-Protokoll“ entfällt (der Stand steht unter „Bestellstatus“; `EmailLog` bleibt technisch bestehen).
30. **Dokumente löschen**: möglich, solange Uploads erlaubt sind (vor „Zur Freigabe“). Antragsteller löschen eigene Uploads, der verantwortliche Bearbeiter alle Uploads. Nie löschbar: freigegebene PDF und Angebotsdokumente (gehören zum Angebot). Jede Löschung steht im Verlauf (Dateiname + SHA-256).
31. **Benutzer löschen** (nur Administratoren, nicht das eigene Konto): Ohne Bezug zu Anträgen wird das Konto entfernt. Sonst wird es gesperrt und anonymisiert (E-Mail `geloescht-<id>@geloescht.invalid`, Passwort/Telefon/Einladung entfernt, `deletedAt`), der Name bleibt für Verlauf und Freigabevermerke erhalten. Ist die Person noch verantwortlich für laufende Anträge, muss zuerst neu zugewiesen werden. Die E-Mail-Adresse ist danach für eine neue Registrierung frei.
32. **Fachabteilungsliste** (`src/config/departments.ts`): Auswahlliste bei Registrierung, Einladung, Einladungsannahme und Benutzerverwaltung; der Server akzeptiert nur Listenwerte. Gruppiert nur nach den vorgegebenen Überschriften (Fachabteilungen, Normalstationen, Intensiv- und Überwachungsbereiche); Zentral-OP bis Sonstige stehen einzeln. Bisherige freie Angaben bleiben erhalten, bis sie geändert werden. Das Feld „Abteilung/Station“ im Antrag bleibt Freitext.
33. **Einladungen** werden nur noch über „Im E-Mail-Programm öffnen“ (`mailto:`) verschickt – kein automatischer Versand, kein Download.
34. **AGH-Formular als PDF** (bis 17.12.2026, als Vorlage `agh` weiter verfügbar): Die PDF ist das unveränderte Original „Investitionsanforderung“ (AGH, Version 3, Stand 03.01.2023), in dessen Formularfelder die Daten geschrieben werden; danach werden die Felder entfernt (nicht mehr editierbar). Passt ein langer Text auch bei 6 pt nicht in sein Feld, wird er gekürzt und vollständig auf einer Anlage-Seite wiedergegeben. 1. Definition Investitionsgut = „Bezeichnung: Beschreibung“. Angebotsdaten (Lieferant, Nummer, Summe brutto) stammen aus dem bevorzugten Angebot; Angebotspreise gelten als brutto. Der Nachweis der digitalen Freigabe (Name, Kennung, Zeitpunkt, Prüfsumme) steht klein unter dem Formular, das Formular selbst bleibt unverändert.
35. **Leere Unterschriftsfelder** (AGH-Vorlage): „Unterschrift Abteilungsleiter/Chefarzt“ und „Unterschrift Leitung Prüfabteilung“ werden nicht befüllt (keine Vorgabe); nur d) erhält Datum und Unterschrift der Klinikleitung.
36. **Unterschriftsbild**: Auf ausdrücklichen Wunsch der Klinikleitung wird ein hochgeladenes Unterschriftsbild bei der eigenen Freigabe eingefügt (ersetzt die ursprüngliche Vorgabe ohne Unterschriftsgrafik). Schutz: nur die Person selbst kann es hochladen, ansehen, ersetzen oder entfernen; es wird ausschließlich bei ihrer eigenen Freigabe verwendet; Hash des Bildes im Freigabedatensatz; bereits erzeugte PDFs ändern sich nicht. Das Bild ist keine qualifizierte elektronische Signatur.
37. **Pflichtfelder vor „Zur Freigabe“** (AGH-Vorlage, seit 16.12.2026 entfallen, siehe 41): zusätzlich b) 1. Prüfende Abteilung, 4. Serviceleistung, 5. Anlieferstelle (bei „Sonstige“ mit Angabe) und ab 100.000 € die Sharepoint-Antrags-ID. Abschnitt c) ist nicht verpflichtend, weil das Controlling (noch) nicht im Portal arbeitet.
38. **Fachabteilung im Antrag**: Antragsteller erhalten ihre Fachabteilung aus dem Konto (serverseitig erzwungen); Technik, Klinikleitung und Administration wählen frei aus der Liste.
39. **Formular „Bedarfsmeldung / Investitionsanforderung“ (seit 16.12.2026, Standardvorlage `bedarfsmeldung`)**: Das Formular (Datenblatt KB Bau/Medizintechnik) lag nur als Screenshot mit Beispielwerten vor. Es wird daher mit pdf-lib nachgezeichnet (Aufbau, Beschriftungen, Kästchen, Kostentabelle, Texte wie im Original, ohne die Beispielwerte); das offizielle Logo wird unverändert aus `public/brand/asklepios-logo.svg` als Vektor übernommen. Feldzuordnung: Ansprechpartner = Fachbereich (Medizintechnik/Betriebstechnik/IT); Klinik / Standort = Klinik, Fachabteilung und Standort des Gerätes; CAFM-Auftragsnr. = bisherige interne Auftragsnummer; Geräteart = Bezeichnung; Lieferant/Hersteller = Lieferant des bevorzugten Angebots (Hersteller ergänzt, falls abweichend); Angebotsnummer Gerät = Nummer des bevorzugten Angebots; „Zusätzliches Gerät“ ist angekreuzt bei Neu oder Erweiterung. Leere Beträge erscheinen wie im Original als 0,00 €.
40. **Kosten nach Finanzierungsart**: Die vier externen Kostenzeilen werden je Finanzierungsart (Eigenmittel, pauschale Fördermittel, Einzelförderung) erfasst (`costSplit`); Zeilensummen und gewählte Finanzierungsarten werden daraus abgeleitet, damit Gesamtsumme und Dashboard unverändert funktionieren. Ältere Anträge ohne Aufteilung zeigen ihre Beträge in der ersten gewählten Finanzierungsart. „Investitionssumme gesamt“ = Summe der externen Kosten; „Gesamtsumme AEL-Konzern“ = Summe der internen Leistungen (Projektleistung Technik, IT-Anbindung intern, Planungsleistung intern) – ohne die Investitionssumme (vom Nutzer bestätigt, entspricht dem Originalbeispiel). Zusätzliche Kostenpositionen gibt es nur noch bei älteren Anträgen.
41. **Pflichtfelder vor „Zur Freigabe“** (Formular Bedarfsmeldung): Geräteart, Fachabteilung, Begründung, Kostenstelle, Ersatz oder zusätzliches Gerät (bei Ersatz mit Gerätenummer), Kosten mindestens einer Finanzierungsart, Summe > 0, Angebote/3-Angebote-Regel, bevorzugtes Angebot, fachliche Empfehlung. Die frühere „Beschreibung“ ist kein Feld des Formulars mehr und optional. „Freigabe der Geräteauswahl“ (Standort/Zentrale) ist optional.
42. **Ein PDF für Unterschrift und Versand**: An Vorschau und finale PDF wird das Dokument des bevorzugten Angebots angehängt (PDF seitenweise, PNG/JPG als Seite). Andere Formate (z. B. Word) können nicht eingebettet werden; dafür steht eine Hinweisseite in der PDF. Die E-Mail an den Einkauf enthält diese Gesamt-PDF.
43. **Benachrichtigungen als Glocke** im Kopfbereich (Zahl der ungelesenen, die 8 neuesten zum Aufklappen); Öffnen einer Meldung markiert sie als gelesen und führt zum Antrag. Die vollständige Liste bleibt unter `/benachrichtigungen` („Alle anzeigen“), ohne eigenen Menüpunkt.
44. **Mindestbetrag 1.000 € netto pro Stück**: Wie im Formular („Investitionsgüter (>1.000 € netto/ ST)“) sind Investitionsanträge erst ab 1.000 € netto pro Stück möglich; darunter erscheint der Hinweis, einen Antrag im Servity zu stellen (Fragen an innendienst.agh@asklepios.com). Maßgeblich ist der Stückpreis, nicht die Gesamtsumme (5 Stühle à 400 € bleiben Servity). Antragsteller geben dafür den geschätzten Nettopreis pro Stück (`estimatedPrice`) und die Stückzahl (`quantity`, Standard 1) an – beides beim Einreichen Pflicht (Entwürfe ohne Preis möglich). Unter 1.000 € ist „Antrag einreichen“ gesperrt, der Server lehnt zusätzlich ab; vor „Zur Freigabe“ prüft die Freigabereife denselben Stückpreis (die Technik kann ihn im internen Bereich korrigieren). Bei Anträgen vor dem 16.12.2026 (ohne Stückzahl) war `estimatedPrice` der geschätzte Gesamtpreis.
45. **Fachliche Empfehlung optional**: Die Empfehlung der Technik ist kein Pflichtfeld für „Zur Freigabe“ mehr (Wunsch der Klinikleitung).
46. **Kein Portal-Vermerk auf dem PDF**: Das Formular enthält keinen Hinweis „Vorschau aus dem InvestPortal …“ und keinen Freigabevermerk am Seitenrand. Der Nachweis der Freigabe (Name, Kennung, Zeitpunkt, SHA-256 des Datenstands, Hash des Unterschriftsbilds) bleibt im Freigabedatensatz und im Verlauf; zusätzlich steht er unsichtbar in den Stichwörtern (Metadaten) der finalen PDF.
47. **Kostenstellen und PSP-Elemente aus festen Listen** (18.12.2026): Kostenstellen (`src/config/costCenters.ts`) und PSP-Elemente (`src/config/pspElements.ts`) stammen aus den Übersichten der Klinik. Zwei exakt gleiche Kostenstellen-Einträge („Fkt.-ber. Dialyse“) wurden zusammengefasst; „Ver-Kst Pauschalinst“ kommt mit zwei Nummern vor und bleibt doppelt (Nummer in der Vorschlagsliste sichtbar). Bei PSP-Elementen nur solche auf `-1-1` oder `-2-2`; die Bezeichnung ist der Text hinter den Sternen (inkl. Kürzel wie „AEM“/„PFM“, im SAP-Auszug auf 20 Zeichen gekürzt). Gesucht wird per Teiltreffer in Bezeichnung und Nummer. Gespeichert wird die Kostenstellennummer; die Bezeichnung wird aus der Liste angezeigt. Ältere Freitext-Kostenstellen bleiben erhalten, bis neu gewählt wird.
48. **Preis optional, drei Angebote ab 5.000 € Angebotspreis netto** (18.12.2026): Der geschätzte Nettopreis pro Stück ist für niemanden ein Pflichtfeld (weder beim Einreichen noch vor „Zur Freigabe“); ist er angegeben und liegt unter 1.000 €, bleibt die Sperre mit Servity-Hinweis. Drei Vergleichsangebote (sonst Begründung) sind erst ab 5.000 € **reinem Angebotspreis der Firma netto** nötig – zusätzliche Kosten wie externe IT-Anbindung zählen nicht. Maßgeblich ist das bevorzugte Angebot; solange keins gewählt ist, das höchste erfasste Angebot. Die Technik wählt je Angebot, ob der Preis netto oder brutto ist (umschaltbar, im Verlauf dokumentiert). Für die 5.000-€-Grenze und den Preisvergleich wird ein Bruttopreis mit dem Regelsatz 19 % MwSt. auf netto zurückgerechnet (Annahme; bei 7 % MwSt. bitte netto eintragen). Bereits vorher erfasste Angebote wurden als brutto gekennzeichnet, weil die Preisspalte bis dahin mit „brutto“ beschriftet war.
