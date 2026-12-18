import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Fingerprint,
  Globe,
  Laptop,
  Lock,
  ScanFace,
  Server,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { translations, type Lang } from './i18n.ts';
import { apiClient, getSavedServerBaseUrl } from './lib/apiClient.ts';
import heroScannerImg from './assets/images/biometric_shield_hero_1797605703249.jpg';
import type { SafeUser } from './server/vaultStore.ts';
import { SignUpFlow } from './components/SignUpFlow.tsx';
import { LoginFlow } from './components/LoginFlow.tsx';
import { RemotePairingView } from './components/RemotePairingView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { AppsSetupView } from './components/AppsSetupView.tsx';
import { ServerSettingsModal } from './components/ServerSettingsModal.tsx';
import { BioVaultBrandMark } from './components/PremiumControls.tsx';

type ActiveRoute = 'overview' | 'signup' | 'login' | 'remote' | 'suite' | 'dashboard';

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [route, setRoute] = useState<ActiveRoute>('overview');
  const [authUser, setAuthUser] = useState<SafeUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [serverUrl, setServerUrl] = useState(getSavedServerBaseUrl());
  const [serverAlive, setServerAlive] = useState<boolean | null>(null);

  const t = translations[lang];

  useEffect(() => {
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('remoteCode')) {
      setRoute('remote');
    } else if (params.get('autostart') === '1') {
      setRoute('signup');
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiClient
      .health()
      .then(() => {
        if (active) setServerAlive(true);
      })
      .catch(() => {
        if (active) setServerAlive(false);
      });
    return () => {
      active = false;
    };
  }, [serverUrl]);

  function handleAuthenticated(user: SafeUser, token: string) {
    setAuthUser(user);
    setAuthToken(token);
    setRoute('dashboard');
  }

  function handleLogout() {
    setAuthUser(null);
    setAuthToken(null);
    setRoute('login');
  }

  const navItems: Array<{ id: ActiveRoute; label: string }> = [
    { id: 'overview', label: t.navOverview },
    { id: 'signup', label: t.navSignUp },
    { id: 'login', label: t.navLogin },
    { id: 'remote', label: t.navRemote },
    { id: 'suite', label: t.navSuite },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F6F8] text-[#0B2E3A]">
      {/* Strict 3-Zone Top Navigation Contract with Custom Brand Emblem */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#DBE4EA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setRoute('overview')}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <BioVaultBrandMark size={34} />
            <span className="text-xl font-extrabold tracking-tight text-[#0E5A6E] font-display">
              {t.brand}
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5B7280]" aria-label="Main navigation">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b-2 ${
                  route === item.id
                    ? 'text-[#0E5A6E] border-[#22B3BF] font-semibold'
                    : 'border-transparent hover:text-[#0B2E3A]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            {authUser && authToken ? (
              <button
                type="button"
                onClick={() => setRoute('dashboard')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0E5A6E] hover:bg-[#0B4757] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {t.navDashboard}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setServerModalOpen(true)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0E5A6E] hover:bg-[#0B4757] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                {t.serverConfig}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Utility Toolbar (Language Switcher, Mobile Nav, Active Server Link) */}
      <div className="border-b border-[#DBE4EA] bg-[#F2F6F8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex md:hidden flex-wrap items-center gap-1.5 w-full">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 ${
                  route === item.id
                    ? 'bg-[#0E5A6E] text-white'
                    : 'bg-white border border-[#DBE4EA] text-[#5B7280]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setServerModalOpen(true)}
            className="inline-flex items-center gap-2 text-xs text-[#5B7280] hover:text-[#0E5A6E] transition-colors"
          >
            <Server className="w-3.5 h-3.5 text-[#0E5A6E]" />
            <span className="font-mono-num">
              {serverUrl || 'Built-in Local / Host Server'} ·{' '}
              {serverAlive === true ? 'Connected' : serverAlive === false ? 'Unreachable' : 'Checking'}
            </span>
          </button>

          <div className="flex items-center gap-1 p-0.5 bg-white border border-[#DBE4EA] rounded-lg">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                lang === 'en' ? 'bg-[#E6F6F8] text-[#0E5A6E]' : 'text-[#5B7280]'
              }`}
            >
              {t.langEnglish}
            </button>
            <button
              type="button"
              onClick={() => setLang('ur')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                lang === 'ur' ? 'bg-[#E6F6F8] text-[#0E5A6E]' : 'text-[#5B7280]'
              }`}
            >
              {t.langUrdu}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {route === 'overview' && (
          <div className="space-y-10">
            <section className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-8 items-stretch">
              <div className="bv-card p-6 sm:p-10 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div className="text-xs font-medium text-[#5B7280] flex items-center gap-2">
                    <span>Face Liveness</span>
                    <span aria-hidden="true">·</span>
                    <span>0.00 Finger Distance</span>
                    <span aria-hidden="true">·</span>
                    <span>CNIC PIN Guard</span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-extrabold text-[#0B2E3A] leading-tight text-balance">
                    {t.heroTitle}
                  </h1>
                  <p className="text-base text-[#5B7280] leading-relaxed">{t.heroSubtitle}</p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setRoute('signup')}
                    className="inline-flex items-center gap-2 px-6 h-12 rounded-xl bg-[#F47B4C] hover:bg-[#E0683A] text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
                  >
                    <span>{t.heroPrimaryCta}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoute('login')}
                    className="inline-flex items-center gap-2 px-6 h-12 rounded-xl border border-[#DBE4EA] bg-[#F7FAFC] hover:bg-[#E6F6F8] text-[#0E5A6E] text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <ScanFace className="w-4 h-4" />
                    <span>{t.heroSecondaryCta}</span>
                  </button>
                </div>
              </div>

              <div className="bv-card overflow-hidden">
                <img
                  src={heroScannerImg}
                  alt="Precision biometric optical scanner hardware"
                  className="w-full h-full object-cover min-h-[280px]"
                  referrerPolicy="no-referrer"
                />
              </div>
            </section>

            {/* 4-Column Capability Strip */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bv-card p-5 space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#E6F6F8] flex items-center justify-center">
                  <ScanFace className="w-5 h-5 text-[#0E5A6E]" />
                </div>
                <h2 className="text-sm font-bold text-[#0B2E3A]">Multi-Pose Face Liveness</h2>
                <p className="text-xs text-[#5B7280] leading-relaxed">
                  Guided Left, Right, Up, Down, and Blink verification with Urdu & English voice prompts.
                </p>
              </div>
              <div className="bv-card p-5 space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#E6F6F8] flex items-center justify-center">
                  <Fingerprint className="w-5 h-5 text-[#0E5A6E]" />
                </div>
                <h2 className="text-sm font-bold text-[#0B2E3A]">Backlight + 0.00 Guide</h2>
                <p className="text-xs text-[#5B7280] leading-relaxed">
                  Auto-activated torch/fill-light with arched finger stencil and live + / 0.00 / - distance lock.
                </p>
              </div>
              <div className="bv-card p-5 space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#E6F6F8] flex items-center justify-center">
                  <Lock className="w-5 h-5 text-[#0E5A6E]" />
                </div>
                <h2 className="text-sm font-bold text-[#0B2E3A]">CNIC-Locked PIN Recovery</h2>
                <p className="text-xs text-[#5B7280] leading-relaxed">
                  6-box segmented PIN gate after biometrics; resetting PIN requires exact registered CNIC.
                </p>
              </div>
              <div className="bv-card p-5 space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#E6F6F8] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-[#0E5A6E]" />
                </div>
                <h2 className="text-sm font-bold text-[#0B2E3A]">Remote PC Unlock</h2>
                <p className="text-xs text-[#5B7280] leading-relaxed">
                  No webcam on desktop? Pair with your phone via live WebSocket QR/6-digit code.
                </p>
              </div>
            </section>

            {/* 3-Platform Suite Cards */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bv-card p-6 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#E6F6F8] flex items-center justify-center">
                  <Smartphone className="w-5 h-5 text-[#0E5A6E]" />
                </div>
                <h3 className="text-lg font-bold text-[#0B2E3A]">{t.suiteAndroidTitle}</h3>
                <p className="text-sm text-[#5B7280]">{t.suiteAndroidDesc}</p>
                <button
                  type="button"
                  onClick={() => setRoute('suite')}
                  className="text-xs font-semibold text-[#0E5A6E] hover:underline"
                >
                  View Kotlin App & Termux Setup
                </button>
              </div>

              <div className="bv-card p-6 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#E6F6F8] flex items-center justify-center">
                  <Globe className="w-5 h-5 text-[#0E5A6E]" />
                </div>
                <h3 className="text-lg font-bold text-[#0B2E3A]">{t.suiteWebTitle}</h3>
                <p className="text-sm text-[#5B7280]">{t.suiteWebDesc}</p>
                <button
                  type="button"
                  onClick={() => setRoute('signup')}
                  className="text-xs font-semibold text-[#0E5A6E] hover:underline"
                >
                  Launch Web Enrollment
                </button>
              </div>

              <div className="bv-card p-6 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#E6F6F8] flex items-center justify-center">
                  <Laptop className="w-5 h-5 text-[#0E5A6E]" />
                </div>
                <h3 className="text-lg font-bold text-[#0B2E3A]">{t.suiteDesktopTitle}</h3>
                <p className="text-sm text-[#5B7280]">{t.suiteDesktopDesc}</p>
                <button
                  type="button"
                  onClick={() => setRoute('remote')}
                  className="text-xs font-semibold text-[#0E5A6E] hover:underline"
                >
                  Open Remote PC Pairing
                </button>
              </div>
            </section>
          </div>
        )}

        {route === 'signup' && (
          <SignUpFlow lang={lang} t={t} onAuthenticated={handleAuthenticated} />
        )}

        {route === 'login' && (
          <LoginFlow
            lang={lang}
            t={t}
            onAuthenticated={handleAuthenticated}
            onGoRemote={() => setRoute('remote')}
          />
        )}

        {route === 'remote' && (
          <RemotePairingView lang={lang} t={t} onAuthenticated={handleAuthenticated} />
        )}

        {route === 'suite' && <AppsSetupView />}

        {route === 'dashboard' && authUser && authToken && (
          <DashboardView user={authUser} token={authToken} t={t} onLogout={handleLogout} />
        )}
      </main>

      <footer className="border-t border-[#DBE4EA] bg-white py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#5B7280]">
          <span>BioVault Cross-Platform Biometric Identity Suite</span>
          <span>Web · Kotlin Jetpack Compose · Windows Electron · Termux Local Server</span>
        </div>
      </footer>

      {serverModalOpen && (
        <ServerSettingsModal
          onClose={() => setServerModalOpen(false)}
          onUpdated={(next) => setServerUrl(next)}
        />
      )}
    </div>
  );
}
