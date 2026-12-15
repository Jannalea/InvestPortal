# InvestPortal im Codespace

Beim ersten Öffnen richtet sich alles selbst ein (Pakete, Datenbank, Beispieldaten, Build).
Das dauert einige Minuten; der Fortschritt steht im Terminal unten.

**So öffnest du die Anwendung:** unten den Reiter **„PORTS“** wählen → in der Zeile **3000 (InvestPortal)**
auf das **Globus-Symbol** („Im Browser öffnen“) klicken. Meist öffnet sich der Tab auch automatisch.

**Testkonten** (Passwort steht im Terminal und in `.env` unter `SEED_PASSWORD`):

| Konto | Rolle |
|---|---|
| `m.schulz@asklepios.test` | Antragstellerin |
| `t.berg@asklepios.test` | Technik/Medizintechnik |
| `j.boehe@asklepios.test` | Klinikmanagement |
| `einkauf@asklepios.test` | Einkauf |
| `admin@asklepios.test` | Administrator |

**Hinweise**
- Nur Testdaten. E-Mails werden nicht versendet, sondern als Datei abgelegt (Menü „E-Mail-Protokoll“).
- Der Codespace hält nach ca. 30 Minuten ohne Nutzung an. Wieder öffnen: github.com → Repository →
  „Code“ → „Codespaces“ → vorhandenen Codespace anklicken. Daten bleiben erhalten.
- Codespace löschen, wenn nicht mehr gebraucht (spart Kontingent): github.com/codespaces.
- Neustart der Anwendung im Terminal: `bash .devcontainer/start.sh`
