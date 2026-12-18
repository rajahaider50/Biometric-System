# BioVault Multi-Phase Roadmap

## Phase 0: Architecture, Feature Registry & Design Tokens
- [x] Define color tokens (`#0E5A6E`, `#22B3BF`, `#F47B4C`, `#F5F8FA`, `#1E9E6A`, `#D93F3F`) and typography (`Plus Jakarta Sans`, `DM Sans`, `JetBrains Mono`, `Noto Nastaliq Urdu`)
- [ ] Create `docs/FEATURES.md` and `docs/ROADMAP.md`
- [ ] Generate crisp studio visual assets (`src/assets/images/`)

## Phase 1: Core Biometric Math, Security & Backend Server
- [ ] Pure biometric vector similarity, liveness state machine, distance meter (`- / 0.00 / +`), and CNIC/PIN validation (`src/lib/biometricMath.ts`)
- [ ] Unit tests using `node:test` (`src/lib/biometricMath.test.ts` & `src/server/vaultStore.test.ts`)
- [ ] Persistent JSON Vault with `scrypt` PIN/password hashing, HMAC CNIC verification, signed challenge tokens, and audit logging (`src/server/vaultStore.ts`)
- [ ] Express API + WebSocket real-time pairing server (`server.ts`)

## Phase 2: Chrome Website & Live Biometric Scanners
- [ ] Bilingual EN/UR (`dir="rtl"`) UI shell with clean 3-zone header and Server URL configuration
- [ ] Sign Up flow with 6-digit PIN + CNIC validation
- [ ] Face Liveness Scanner (Multi-pose + Blink + Voice TTS guidance + MediaPipe/Canvas fallback)
- [ ] Finger/Hand Scanner (`0.00` live distance meter, Mobile R4/L4/RT/LT sequence & Desktop 5-finger full-hand guide)
- [ ] Login flow (Identifier -> Face OR Finger single choice -> 6-digit PIN -> CNIC-locked Forgot/Change PIN)
- [ ] Remote PC-to-Mobile WebSocket pairing screen & User Dashboard

## Phase 3: Native Android App (Kotlin + Jetpack Compose)
- [ ] Complete Gradle + Kotlin + Jetpack Compose project (`android-app/`)
- [ ] CameraX + ML Kit Face Detection & Hand/Distance Analyzer (`0.00` meter)
- [ ] Server URL Settings screen (connects directly to Termux LAN URL or cloud server)
- [ ] GitHub Actions APK build workflow (`.github/workflows/build-artifacts.yml`)

## Phase 4: Windows Desktop `.exe` App, Local Server `.exe` & Termux Setup
- [ ] Electron Desktop App + NSIS `.exe` Installer configuration (`desktop-app/`)
- [ ] Standalone Windows Local Server `.exe` launcher (`desktop-server/`)
- [ ] Termux 1-command installer script (`scripts/termux-setup.sh`) with step-by-step `[PASS]/[FAIL]` diagnostics
- [ ] Website 1-command live host script (`scripts/host-website.sh`)

## Phase 5: Verification, Browser Critique & Polish
- [ ] Run `node:test` suite
- [ ] Compile TypeScript, lint, and production Vite build
- [ ] Playwright Chromium browser verification across desktop (`1440x900`) and mobile (`390x844`)
- [ ] Finalize docs status and deliver clear setup instructions
