#!/usr/bin/env bash
# BioVault One-Command Website Live Host Script (Vercel + Production Build)

set -u

echo "=========================================="
echo "  BioVault Website Live Host Launcher"
echo "=========================================="

if ! npm run lint; then
  echo "[FAIL] TypeScript check failed."
  exit 1
fi

if ! npm run build; then
  echo "[FAIL] Production build failed."
  exit 1
fi

echo "[PASS] Production bundle built in ./dist"

if command -v vercel >/dev/null 2>&1; then
  echo "Deploying to Vercel Free Hosting..."
  vercel --prod
else
  echo "Vercel CLI not found. Installing vercel globally or running local production server..."
  echo "To deploy to Vercel anytime, run: npx vercel --prod"
  NODE_ENV=production PORT=3000 npx tsx server.ts
fi
