#!/usr/bin/env bash
# Startet InvestPortal im Codespace (postAttachCommand).
cd "$(dirname "$0")/.."
pw=$(grep '^SEED_PASSWORD=' .env 2>/dev/null | cut -d= -f2- | tr -d '"')
cat <<INFO

  ┌──────────────────────────────────────────────────────────────┐
     InvestPortal startet …
     Öffnen: Reiter „PORTS“ → Zeile 3000 → Globus-Symbol
     Anmeldung z. B. mit  j.boehe@asklepios.test  (Klinikmanagement)
     Passwort aller Testkonten:  ${pw}
     Nur Testdaten – E-Mails gehen nicht hinaus (Testmodus).
  └──────────────────────────────────────────────────────────────┘

INFO
if curl -s -o /dev/null http://localhost:3000/login; then
  echo "Die Anwendung läuft bereits."
  exit 0
fi
[ -d .next ] || npm run build
exec npm start
