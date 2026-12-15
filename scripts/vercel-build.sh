#!/usr/bin/env bash
# Build auf Vercel: prüfen → Datenbank migrieren → (optional Demodaten) → Admin anlegen → Next-Build.
# Wird über "vercel-build" in package.json bzw. buildCommand in vercel.json aufgerufen.
set -euo pipefail

fail() { echo; echo "❌ $1"; echo; exit 1; }

[ -n "${DATABASE_URL:-}${POSTGRES_URL:-}" ] || fail "DATABASE_URL fehlt. In Vercel: Projekt → Storage → Neon-Datenbank anlegen und mit dem Projekt verbinden, danach erneut deployen."
[ "${#SESSION_SECRET}" -ge 32 ] 2>/dev/null || fail "SESSION_SECRET fehlt oder ist kürzer als 32 Zeichen. In Vercel: Settings → Environment Variables."

echo "▶ Datenbank-Migrationen"
npx prisma migrate deploy

if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
  echo "▶ Demodaten (SEED_DEMO_DATA=true)"
  npm run db:seed
fi

echo "▶ Administrator-Zugang"
npx tsx --conditions=react-server prisma/bootstrap.ts

echo "▶ Next.js-Build"
npx next build
