#!/usr/bin/env bash
# BioVault Termux One-Command Setup & Live Server Runner
# Tracks every command as PASS or FAIL and prints the final connection report.

set -u

PASS_COUNT=0
FAIL_COUNT=0
declare -a REPORT_LINES=()

run_step() {
  local step_name="$1"
  local cmd="$2"
  echo ""
  echo "==> Running: $step_name"
  if eval "$cmd"; then
    PASS_COUNT=$((PASS_COUNT + 1))
    REPORT_LINES+=("[PASS] $step_name")
    echo "[PASS] $step_name"
    return 0
  else
    local code=$?
    FAIL_COUNT=$((FAIL_COUNT + 1))
    REPORT_LINES+=("[FAIL] $step_name (exit code $code)")
    echo "[FAIL] $step_name failed with exit code $code"
    return $code
  fi
}

echo "============================================================"
echo "  BioVault Termux Server Installer & Diagnostics Runner"
echo "============================================================"

# Step 1: Verify Termux / Linux Node.js runtime
if command -v pkg >/dev/null 2>&1; then
  run_step "Update Termux package index" "pkg update -y" || true
  run_step "Ensure Node.js LTS, Git & iproute2 are installed" "pkg install -y nodejs-lts git iproute2" || true
else
  run_step "Verify Node.js installation" "command -v node >/dev/null 2>&1" || true
fi

run_step "Check Node.js version (>=18 required)" "node -e 'process.exit(Number(process.versions.node.split(\".\")[0]) >= 18 ? 0 : 1)'" || true
run_step "Check npm availability" "command -v npm >/dev/null 2>&1" || true

# Step 2: Install project dependencies cleanly
run_step "Install Node dependencies" "npm install --no-audit --no-fund" || true

# Step 3: Initialize .env if absent
if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  run_step "Create .env from .env.example" "cp .env.example .env" || true
else
  PASS_COUNT=$((PASS_COUNT + 1))
  REPORT_LINES+=("[PASS] Environment file .env ready")
fi

# Step 4: Build frontend production assets
run_step "Build production web assets (vite build)" "npm run build" || true

# Step 5: Detect local Wi-Fi IP for Android / Desktop connection
LAN_IP=""
if command -v ip >/dev/null 2>&1; then
  LAN_IP=$(ip -4 addr show 2>/dev/null | awk '/inet / && $2 !~ /^127\./ {split($2,a,"/"); print a[1]; exit}')
fi
if [ -z "$LAN_IP" ] && command -v ifconfig >/dev/null 2>&1; then
  LAN_IP=$(ifconfig 2>/dev/null | awk '/inet / && $2 != "127.0.0.1" {print $2; exit}')
fi
[ -z "$LAN_IP" ] && LAN_IP="127.0.0.1"

echo ""
echo "============================================================"
echo "  EXECUTION SUMMARY REPORT"
echo "============================================================"
for line in "${REPORT_LINES[@]}"; do
  echo "  $line"
done
echo "------------------------------------------------------------"
echo "  PASSED: $PASS_COUNT   |   FAILED: $FAIL_COUNT"
echo "============================================================"

if [ "$FAIL_COUNT" -gt 0 ]; then
  echo ""
  echo "[ERROR] One or more setup commands failed above."
  echo "Fix the [FAIL] item(s) listed above and re-run: bash scripts/termux-setup.sh"
  exit 1
fi

echo ""
echo "Setup complete! Copy this Server Link into BioVault App > Server Settings:"
echo "  Local Phone Link : http://localhost:3000"
echo "  Wi-Fi LAN Link   : http://${LAN_IP}:3000"
echo ""
echo "Keep Termux open to keep the server running. Starting server now..."
echo ""

if [ -x "./node_modules/.bin/tsx" ]; then
  NODE_ENV=production PORT=3000 ./node_modules/.bin/tsx server.ts
else
  NODE_ENV=production PORT=3000 node server.ts
fi
