#!/usr/bin/env bash
# ==============================================================================
#  BIOMETRIC SYSTEM — Termux Single-Command Installer & Live Console
#  Starts Unified Backend API + Chrome Website + WebSocket Remote PC Server
# ==============================================================================

set -u

PASS_COUNT=0
FAIL_COUNT=0
declare -a REPORT_LINES=()

# ANSI Colors (Clean Medical/Biometric Teal & Emerald Terminal Palette)
C_RESET="\033[0m"
C_BOLD="\033[1m"
C_TEAL="\033[38;5;37m"
C_CYAN="\033[38;5;44m"
C_GREEN="\033[38;5;42m"
C_RED="\033[38;5;196m"
C_YELLOW="\033[38;5;214m"
C_DIM="\033[38;5;244m"

draw_banner() {
  clear 2>/dev/null || true
  printf "${C_TEAL}${C_BOLD}"
  echo "╔══════════════════════════════════════════════════════════════════════╗"
  echo "║             BIOMETRIC SYSTEM  ·  TERMUX LIVE SERVER SETUP            ║"
  echo "║        Website Portal  +  Android API  +  Windows Remote WS          ║"
  echo "╚══════════════════════════════════════════════════════════════════════╝"
  printf "${C_RESET}\n"
}

run_step() {
  local step_name="$1"
  local cmd="$2"
  printf "${C_CYAN}==> [STEP]${C_RESET} %s\n" "$step_name"
  if eval "$cmd"; then
    PASS_COUNT=$((PASS_COUNT + 1))
    REPORT_LINES+=("[PASS] $step_name")
    printf "${C_GREEN}[PASS]${C_RESET} %s\n\n" "$step_name"
    return 0
  else
    local code=$?
    FAIL_COUNT=$((FAIL_COUNT + 1))
    REPORT_LINES+=("[FAIL] $step_name (exit code $code)")
    printf "${C_RED}[FAIL]${C_RESET} %s (exit code %s)\n\n" "$step_name" "$code"
    return $code
  fi
}

draw_banner

# 1. System Packages
if command -v pkg >/dev/null 2>&1; then
  run_step "Update Termux package index" "pkg update -y" || true
  run_step "Install Node.js LTS, Git & iproute2" "pkg install -y nodejs-lts git iproute2" || true
else
  run_step "Verify Node.js runtime" "command -v node >/dev/null 2>&1" || true
fi

run_step "Verify Node.js >= 18" "node -e 'process.exit(Number(process.versions.node.split(\".\")[0]) >= 18 ? 0 : 1)'" || true
run_step "Verify npm CLI" "command -v npm >/dev/null 2>&1" || true

# 2. Clean dependency installation (legacy-peer-deps resolves Vite/esbuild peer mismatch cleanly)
run_step "Install Node packages (--legacy-peer-deps)" "npm install --legacy-peer-deps --no-audit --no-fund" || true

# 3. Environment config
if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  run_step "Initialize .env configuration" "cp .env.example .env" || true
else
  PASS_COUNT=$((PASS_COUNT + 1))
  REPORT_LINES+=("[PASS] Environment file .env ready")
fi

# 4. Production build for Website + API
run_step "Build Biometric Website bundle (vite build)" "npm run build" || true

# 5. Detect Wi-Fi / LAN IPv4
LAN_IP=""
if command -v ip >/dev/null 2>&1; then
  LAN_IP=$(ip -4 addr show 2>/dev/null | awk '/inet / && $2 !~ /^127\./ {split($2,a,"/"); print a[1]; exit}')
fi
if [ -z "$LAN_IP" ] && command -v ifconfig >/dev/null 2>&1; then
  LAN_IP=$(ifconfig 2>/dev/null | awk '/inet / && $2 != "127.0.0.1" {print $2; exit}')
fi
[ -z "$LAN_IP" ] && LAN_IP="127.0.0.1"

draw_banner
printf "${C_BOLD}  DIAGNOSTIC EXECUTION REPORT${C_RESET}\n"
echo "  --------------------------------------------------------------------"
for line in "${REPORT_LINES[@]}"; do
  if [[ "$line" == \[PASS\]* ]]; then
    printf "  ${C_GREEN}%s${C_RESET}\n" "$line"
  else
    printf "  ${C_RED}%s${C_RESET}\n" "$line"
  fi
done
echo "  --------------------------------------------------------------------"
printf "  ${C_GREEN}PASSED: %s${C_RESET}   |   ${C_RED}FAILED: %s${C_RESET}\n\n" "$PASS_COUNT" "$FAIL_COUNT"

if [ "$FAIL_COUNT" -gt 0 ]; then
  printf "${C_RED}${C_BOLD}[ERROR] Setup encountered %s failure(s).${C_RESET}\n" "$FAIL_COUNT"
  echo "Review the [FAIL] lines above, resolve network/storage issue, and re-run:"
  echo "  bash scripts/termux-setup.sh"
  exit 1
fi

printf "${C_TEAL}${C_BOLD}  LIVE CONNECTION LINKS (WEBSITE + ANDROID APK + WINDOWS PC)${C_RESET}\n"
echo "  ╔══════════════════════════════════════════════════════════════════╗"
printf "  ║  Chrome Website (This Phone) : ${C_CYAN}http://localhost:3000${C_RESET}             ║\n"
printf "  ║  App / PC Wi-Fi LAN Link     : ${C_GREEN}http://%s:3000${C_RESET}\n" "$LAN_IP"
printf "  ║  Remote PC WebSocket         : ${C_CYAN}ws://%s:3000/ws${C_RESET}\n" "$LAN_IP"
echo "  ╚══════════════════════════════════════════════════════════════════╝"
echo ""
printf "${C_YELLOW}  TIP:${C_RESET} Paste the Wi-Fi LAN Link above into BioVault App > Server Settings.\n"
printf "${C_DIM}  Keep Termux open to keep both the Website and App Server live.${C_RESET}\n"
echo "========================================================================"
echo ""

if [ -x "./node_modules/.bin/tsx" ]; then
  NODE_ENV=production PORT=3000 ./node_modules/.bin/tsx server.ts
else
  NODE_ENV=production PORT=3000 node server.ts
fi
