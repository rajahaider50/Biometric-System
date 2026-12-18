import { useState } from 'react';
import { Check, Copy, Globe, Laptop, Server, Smartphone, Terminal } from 'lucide-react';

export function AppsSetupView() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  function copyCmd(id: string, text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
  }

  const termuxCommand = `pkg update -y && pkg install -y git nodejs-lts && git clone https://github.com/YOUR_USER/YOUR_REPO.git biovault && cd biovault && bash scripts/termux-setup.sh`;
  const webHostCommand = `bash scripts/host-website.sh`;
  const desktopBuildCommand = `cd desktop-app && npm install && npm run dist:win`;
  const serverExeCommand = `cd desktop-server && npm install && npm run build:exe`;
  const androidBuildCommand = `cd android-app && ./gradlew assembleDebug`;

  const blocks = [
    {
      id: 'termux',
      icon: Terminal,
      title: '1. Termux Local Android Server (1-Command Setup + PASS/FAIL Report)',
      desc: 'Runs Node.js + Express + WebSocket Vault directly inside Android Termux. Tracks every installation command as [PASS] or [FAIL] and prints your live LAN server URL (e.g. http://192.168.x.x:3000) to paste into App Server Settings.',
      cmd: termuxCommand,
      outputPath: 'scripts/termux-setup.sh',
    },
    {
      id: 'android',
      icon: Smartphone,
      title: '2. Native Android App (Kotlin + Jetpack Compose + CameraX + ML Kit)',
      desc: 'Complete Android Studio / Gradle source in /android-app with Face Liveness, 0.00 Finger Distance Meter, Urdu/English TTS, Remote PC Scanner, and editable Server URL screen. Push to GitHub to auto-generate the .apk via GitHub Actions.',
      cmd: androidBuildCommand,
      outputPath: 'android-app/app/build/outputs/apk/debug/app-debug.apk',
    },
    {
      id: 'desktop',
      icon: Laptop,
      title: '3. Windows Desktop Software (.exe Real NSIS Installer)',
      desc: 'Electron + TypeScript Windows desktop installer in /desktop-app with 5-finger webcam hand scanning, Mobile Remote pairing, and custom Server URL configuration.',
      cmd: desktopBuildCommand,
      outputPath: 'desktop-app/release/BioVault-Desktop-Setup.exe',
    },
    {
      id: 'server-exe',
      icon: Server,
      title: '4. Windows Local Server Runner (.exe Setup)',
      desc: 'Standalone Windows server launcher in /desktop-server that checks dependencies, boots the BioVault API + WebSocket server, and prints LAN connection links.',
      cmd: serverExeCommand,
      outputPath: 'desktop-server/release/BioVault-Local-Server-Setup.exe',
    },
    {
      id: 'website',
      icon: Globe,
      title: '5. Chrome Website 1-Command Live Host (Vercel / Local)',
      desc: 'Builds the production Vite bundle and deploys straight to Vercel free hosting (or serves locally on port 3000).',
      cmd: webHostCommand,
      outputPath: 'scripts/host-website.sh',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="bg-white border border-[#E2E9ED] rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6 items-center">
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-[#0B2E3A]">Multi-Platform Suite & Server Commands</h2>
          <p className="text-sm text-[#5B7280] leading-relaxed">
            Every product shares one unified backend protocol. Use Termux for instant local Android hosting, Railway/Render for cloud persistence, Vercel for the Chrome website, and GitHub Actions (`.github/workflows/build-artifacts.yml`) to compile the signed Android `.apk` and Windows `.exe` installers.
          </p>
        </div>
        <div className="rounded-xl overflow-hidden border border-[#E2E9ED] aspect-[16/9]">
          <img
            src="/src/assets/images/android_desktop_suite_1797605703377.jpg"
            alt="BioVault multi-platform desktop and mobile setup"
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>

      <div className="space-y-4">
        {blocks.map((b) => {
          const Icon = b.icon;
          const isCopied = copiedId === b.id;
          return (
            <div key={b.id} className="bg-white border border-[#E2E9ED] rounded-2xl p-6 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#E6F6F8] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-[#0E5A6E]" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#0B2E3A]">{b.title}</h3>
                    <p className="text-xs text-[#5B7280] mt-1">{b.desc}</p>
                  </div>
                </div>
                <span className="font-mono-num text-[11px] text-[#5B7280]">{b.outputPath}</span>
              </div>

              <div className="flex items-center justify-between gap-3 bg-[#0B2E3A] text-[#E6F6F8] rounded-xl px-4 py-3">
                <code className="text-xs font-mono-num overflow-x-auto whitespace-nowrap">{b.cmd}</code>
                <button
                  type="button"
                  onClick={() => copyCmd(b.id, b.cmd)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white shrink-0"
                >
                  {isCopied ? <Check className="w-3.5 h-3.5 text-[#22B3BF]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isCopied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
