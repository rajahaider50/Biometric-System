import { useState } from 'react';
import { Check, Copy, Globe, Laptop, Server, Smartphone, Terminal } from 'lucide-react';
import suitePreviewImg from '../assets/images/android_desktop_suite_1797605703377.jpg';

export function AppsSetupView() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [repoUrl, setRepoUrl] = useState('https://github.com/rajahaider50/Biometric-System.git');

  function copyCmd(id: string, text: string) {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
  }

  const cleanRepo = repoUrl.trim() || 'https://github.com/YOUR_USERNAME/YOUR_REPO.git';
  const termuxOneLine = `rm -rf ~/biovault && pkg update -y && pkg install -y git nodejs-lts iproute2 && git clone ${cleanRepo} ~/biovault && cd ~/biovault && bash scripts/termux-setup.sh`;
  const termuxRestartOnly = `cd ~/biovault && bash scripts/termux-setup.sh`;
  const webHostCommand = `bash scripts/host-website.sh`;
  const desktopBuildCommand = `node desktop-app/build-desktop.mjs`;
  const serverExeCommand = `node desktop-server/build-server.mjs`;
  const androidBuildCommand = `cd android-app && ./gradlew assembleDebug`;

  const blocks = [
    {
      id: 'termux',
      icon: Terminal,
      title: '1. Termux Single-Command Installer (Clone + Install + Run + LAN Link)',
      desc: 'Copy and paste this single command into Termux on your Android phone. It cleanly clones your repo, fixes peer dependencies, runs PASS/FAIL diagnostics, starts the server, and prints your Wi-Fi LAN link.',
      cmd: termuxOneLine,
      outputPath: 'scripts/termux-setup.sh',
    },
    {
      id: 'termux-restart',
      icon: Terminal,
      title: '1B. Termux Quick Restart Command (Next Time)',
      desc: 'Once cloned, use this short command whenever you reopen Termux to start the server again.',
      cmd: termuxRestartOnly,
      outputPath: 'Termux local port 3000',
    },
    {
      id: 'android',
      icon: Smartphone,
      title: '2. Native Android App (Kotlin + Jetpack Compose + CameraX + ML Kit)',
      desc: 'Includes custom BioVault Launcher Icon, auto rear Flashlight during finger scan, Easypaisa-style 4-finger overlay, and 6-box Fintech PIN Pad. Download BioVault-Android-APK from GitHub Actions.',
      cmd: androidBuildCommand,
      outputPath: 'BioVault-Android-APK (.apk)',
    },
    {
      id: 'desktop',
      icon: Laptop,
      title: '3. Windows Desktop Software (.exe Real NSIS Installer)',
      desc: 'Self-contained Electron Windows setup with custom app icon, embedded port 3000 local server, bundled web UI, 5-finger scanner, and Mobile Remote Unlock.',
      cmd: desktopBuildCommand,
      outputPath: 'BioVault-Desktop-Setup.exe',
    },
    {
      id: 'server-exe',
      icon: Server,
      title: '4. Windows Local Server Runner (.exe Setup)',
      desc: 'Standalone Windows server executable that requires zero external Node.js installation on Windows.',
      cmd: serverExeCommand,
      outputPath: 'BioVault-Local-Server-Setup.exe',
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
      <div className="bv-card p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6 items-center">
        <div className="space-y-3">
          <h2 className="text-2xl font-bold text-[#0B2E3A]">Multi-Platform Suite & Step-by-Step Setup</h2>
          <p className="text-sm text-[#5B7280] leading-relaxed">
            Enter your GitHub repository URL below to generate your exact ready-to-paste Termux single command. All platforms connect to one backend link configurable inside Server Settings.
          </p>
          <div className="space-y-1.5 pt-1">
            <label htmlFor="github-repo-input" className="block text-xs font-semibold text-[#0B2E3A]">
              Your GitHub Repository URL (Auto-updates Termux Command)
            </label>
            <div className="bv-field-shell">
              <input
                id="github-repo-input"
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/username/biovault.git"
                className="w-full bg-transparent text-xs font-mono-num text-[#0B2E3A] focus:outline-none"
              />
            </div>
          </div>
        </div>
        <div className="rounded-2xl overflow-hidden border border-[#DBE4EA] aspect-[16/9]">
          <img
            src={suitePreviewImg}
            alt="BioVault multi-platform desktop and mobile setup"
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>

      <div className="bv-card p-6 space-y-3">
        <h3 className="text-base font-bold text-[#0B2E3A]">Step-by-Step Launch Checklist</h3>
        <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm text-[#5B7280]">
          <li>
            <span className="font-semibold text-[#0B2E3A]">Push to GitHub:</span> Upload this full project folder to your GitHub repository (`main` branch).
          </li>
          <li>
            <span className="font-semibold text-[#0B2E3A]">Download APK & EXE:</span> Open GitHub &gt; <span className="font-semibold text-[#0B2E3A]">Actions</span> tab &gt; wait for green check &gt; download <span className="font-mono-num text-[#0E5A6E]">BioVault-Android-APK</span> and <span className="font-mono-num text-[#0E5A6E]">BioVault-Windows-Installers</span>.
          </li>
          <li>
            <span className="font-semibold text-[#0B2E3A]">Start Local Server in Termux (or Windows Server .exe):</span> Paste Command #1 below into Termux. Copy the printed <span className="font-mono-num text-[#0E5A6E]">http://192.168.x.x:3000</span> link.
          </li>
          <li>
            <span className="font-semibold text-[#0B2E3A]">Connect App:</span> Open the Android App or Windows Desktop App &gt; <span className="font-semibold text-[#0B2E3A]">Server Settings</span> &gt; paste that link and click Save &amp; Test.
          </li>
        </ol>
      </div>

      <div className="space-y-4">
        {blocks.map((b) => {
          const Icon = b.icon;
          const isCopied = copiedId === b.id;
          return (
            <div key={b.id} className="bv-card p-6 space-y-3">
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
