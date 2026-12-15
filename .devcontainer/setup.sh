#!/usr/bin/env bash
# Einmalige Einrichtung im Codespace (postCreateCommand).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "▶ Erzeuge .env aus .env.example"
  cp .env.example .env
  secret=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")
  sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=\"${secret}\"|" .env
  sed -i 's|^SHOW_TEST_ACCOUNTS=.*|SHOW_TEST_ACCOUNTS="true"|' .env
  if [ -n "${CODESPACE_NAME:-}" ]; then
    url="https://${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
    sed -i "s|^APP_BASE_URL=.*|APP_BASE_URL=\"${url}\"|" .env
  fi
fi

echo "▶ Installiere Pakete"
npm ci

echo "▶ Warte auf die Datenbank"
for i in $(seq 1 30); do
  if npx prisma migrate deploy; then break; fi
  [ "$i" -eq 30 ] && { echo "Datenbank nicht erreichbar"; exit 1; }
  sleep 2
done

echo "▶ Lege Beispieldaten an"
npm run db:seed

echo "▶ Baue die Anwendung"
npm run build
echo "✔ Einrichtung abgeschlossen"
