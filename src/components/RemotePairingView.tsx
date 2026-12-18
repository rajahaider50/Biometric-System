import { useEffect, useRef, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Laptop, RefreshCw, Smartphone, Wifi } from 'lucide-react';
import { apiClient, buildWsUrl } from '../lib/apiClient.ts';
import type { BiometricModality, SafeUser } from '../server/vaultStore.ts';
import remotePairImg from '../assets/images/remote_pair_illustration_1797605702419.jpg';
import type { Lang, Translations } from '../i18n.ts';
import { FaceScanner } from './FaceScanner.tsx';
import { FingerScanner } from './FingerScanner.tsx';

interface RemotePairingViewProps {
  lang: Lang;
  t: Translations;
  onAuthenticated: (user: SafeUser, token: string) => void;
}

export function RemotePairingView({ lang, t, onAuthenticated }: RemotePairingViewProps) {
  const [tab, setTab] = useState<'pc' | 'mobile'>('pc');

  // PC Waiter state
  const [pairingCode, setPairingCode] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [pcStatus, setPcStatus] = useState<'idle' | 'waiting' | 'verified'>('idle');
  const [pcError, setPcError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Mobile Verifier state
  const [mobileCode, setMobileCode] = useState('');
  const [mobileIdentifier, setMobileIdentifier] = useState('');
  const [mobileModality, setMobileModality] = useState<BiometricModality>('face');
  const [mobileEmbedding, setMobileEmbedding] = useState<number[] | null>(null);
  const [mobilePin, setMobilePin] = useState('');
  const [mobileSuccess, setMobileSuccess] = useState<string | null>(null);
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [mobileLoading, setMobileLoading] = useState(false);

  async function createNewSession() {
    setPcError(null);
    setPcStatus('waiting');
    try {
      const session = await apiClient.createRemoteSession('Desktop Terminal');
      setPairingCode(session.pairingCode);

      const url = `${window.location.origin}/?remoteCode=${session.pairingCode}`;
      const qr = await QRCode.toDataURL(url, { width: 220, margin: 1, color: { dark: '#0B2E3A', light: '#FFFFFF' } });
      setQrDataUrl(qr);

      if (wsRef.current) {
        wsRef.current.close();
      }
      const ws = new WebSocket(buildWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        ws.send(JSON.stringify({ type: 'remote:join', pairingCode: session.pairingCode }));
      };

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            pairingCode?: string;
            exchangeToken?: string;
          };
          if (msg.type === 'remote:verified' && msg.exchangeToken && msg.pairingCode) {
            setPcStatus('verified');
            const auth = await apiClient.exchangeRemoteToken({
              pairingCode: msg.pairingCode,
              exchangeToken: msg.exchangeToken,
            });
            onAuthenticated(auth.user, auth.token);
          }
        } catch (err) {
          setPcError(err instanceof Error ? err.message : 'Remote exchange failed.');
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
      };
    } catch (err) {
      setPcError(err instanceof Error ? err.message : 'Could not create remote pairing session.');
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('remoteCode');
    if (code) {
      setTab('mobile');
      setMobileCode(code);
    } else {
      createNewSession();
    }
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  async function handleMobileApprove(e: FormEvent) {
    e.preventDefault();
    setMobileError(null);
    setMobileSuccess(null);

    if (!mobileEmbedding || mobileEmbedding.length === 0) {
      setMobileError('Complete Face or Finger scan first.');
      return;
    }

    setMobileLoading(true);
    try {
      const res = await apiClient.completeRemoteVerification({
        pairingCode: mobileCode.trim(),
        identifier: mobileIdentifier.trim(),
        modality: mobileModality,
        embedding: mobileEmbedding,
        pin: mobilePin,
      });
      setMobileSuccess(res.message);
    } catch (err) {
      setMobileError(err instanceof Error ? err.message : 'Remote verification failed.');
    } finally {
      setMobileLoading(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="bg-white border border-[#E2E9ED] rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6 items-center">
        <div className="space-y-3">
          <h2 className="text-2xl font-bold text-[#0B2E3A]">{t.remoteTitle}</h2>
          <p className="text-sm text-[#5B7280] leading-relaxed">{t.remoteSubtitle}</p>
          <div className="flex items-center gap-1 p-1 bg-[#F5F8FA] border border-[#E2E9ED] rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setTab('pc')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                tab === 'pc' ? 'bg-white text-[#0E5A6E] shadow-xs' : 'text-[#5B7280]'
              }`}
            >
              <Laptop className="w-4 h-4" />
              <span>Desktop Terminal (Wait)</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('mobile')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                tab === 'mobile' ? 'bg-white text-[#0E5A6E] shadow-xs' : 'text-[#5B7280]'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Mobile Verifier (Approve)</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl overflow-hidden border border-[#E2E9ED] bg-[#F5F8FA] aspect-[4/3]">
          <img
            src={remotePairImg}
            alt="Wireless pairing between desktop computer and smartphone biometric scanner"
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>

      {tab === 'pc' && (
        <div className="bg-white border border-[#E2E9ED] rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="space-y-4 max-w-md">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0E5A6E]">
              <Wifi className="w-4 h-4" />
              <span>
                WebSocket Channel: {wsConnected ? 'Connected & Listening' : 'Connecting...'}
              </span>
            </div>
            <h3 className="text-xl font-bold text-[#0B2E3A]">Pair Your Mobile Device</h3>
            <p className="text-sm text-[#5B7280]">
              Open the BioVault Mobile App (or switch to the Mobile Verifier tab on your phone), enter the 6-digit pairing code below, and verify Face or Finger + PIN.
            </p>

            <div className="p-4 rounded-xl bg-[#F5F8FA] border border-[#E2E9ED] flex items-center justify-between">
              <div>
                <p className="text-xs text-[#5B7280]">6-Digit Pairing Code</p>
                <p className="text-3xl font-bold font-mono-num tracking-[0.2em] text-[#0E5A6E]">
                  {pairingCode || '------'}
                </p>
              </div>
              <button
                type="button"
                onClick={createNewSession}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E2E9ED] bg-white text-xs font-semibold text-[#0B2E3A] hover:bg-[#E6F6F8]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>

            {pcError && (
              <p className="text-xs font-medium text-[#D93F3F]">{pcError}</p>
            )}
            {pcStatus === 'verified' && (
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1E9E6A]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Mobile approval received! Unlocking dashboard...</span>
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl border border-[#E2E9ED] bg-white flex flex-col items-center gap-2 shrink-0">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="Pairing QR Code" className="w-48 h-48" />
            ) : (
              <div className="w-48 h-48 bg-[#F5F8FA] rounded-xl flex items-center justify-center text-xs text-[#8FA1AB]">
                Generating QR...
              </div>
            )}
            <span className="text-xs text-[#5B7280]">Scan with BioVault Mobile</span>
          </div>
        </div>
      )}

      {tab === 'mobile' && (
        <div className="bg-white border border-[#E2E9ED] rounded-2xl p-6 sm:p-8 space-y-6">
          <h3 className="text-xl font-bold text-[#0B2E3A]">Approve Desktop Login From Phone</h3>

          {mobileError && (
            <div className="px-4 py-3 rounded-xl bg-[#FDF0F0] border border-[#D93F3F]/30 text-sm text-[#D93F3F]">
              {mobileError}
            </div>
          )}
          {mobileSuccess && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-[#E8F8F0] border border-[#1E9E6A]/30 text-sm text-[#1E9E6A] font-medium">
              <CheckCircle2 className="w-4 h-4" />
              <span>{mobileSuccess}</span>
            </div>
          )}

          <form onSubmit={handleMobileApprove} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="rem-code" className="block text-xs font-semibold text-[#0B2E3A]">
                  PC Pairing Code
                </label>
                <input
                  id="rem-code"
                  type="text"
                  maxLength={6}
                  required
                  value={mobileCode}
                  onChange={(e) => setMobileCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit code from PC"
                  className="w-full h-12 px-4 rounded-xl border border-[#E2E9ED] bg-[#F5F8FA] text-sm font-mono-num"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rem-id" className="block text-xs font-semibold text-[#0B2E3A]">
                  Username / Phone / CNIC
                </label>
                <input
                  id="rem-id"
                  type="text"
                  required
                  value={mobileIdentifier}
                  onChange={(e) => setMobileIdentifier(e.target.value)}
                  placeholder="ali_raza"
                  className="w-full h-12 px-4 rounded-xl border border-[#E2E9ED] bg-[#F5F8FA] text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileModality('face');
                  setMobileEmbedding(null);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                  mobileModality === 'face'
                    ? 'bg-[#E6F6F8] border-[#22B3BF] text-[#0E5A6E]'
                    : 'bg-white border-[#E2E9ED] text-[#5B7280]'
                }`}
              >
                Face Verification
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileModality('finger');
                  setMobileEmbedding(null);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                  mobileModality === 'finger'
                    ? 'bg-[#E6F6F8] border-[#22B3BF] text-[#0E5A6E]'
                    : 'bg-white border-[#E2E9ED] text-[#5B7280]'
                }`}
              >
                Finger Verification
              </button>
            </div>

            {!mobileEmbedding ? (
              mobileModality === 'face' ? (
                <FaceScanner
                  mode="verify"
                  lang={lang}
                  t={t}
                  onComplete={(res) => setMobileEmbedding(res.embedding)}
                />
              ) : (
                <FingerScanner
                  mode="verify"
                  deviceProfile="mobile"
                  lang={lang}
                  t={t}
                  onComplete={(res) => setMobileEmbedding(res.primaryVector)}
                />
              )
            ) : (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-[#E8F8F0] border border-[#1E9E6A]/30 text-xs font-semibold text-[#1E9E6A]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Biometric vector captured cleanly. Enter 6-digit PIN below to unlock PC.</span>
              </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1.5 w-full sm:w-64">
                <label htmlFor="rem-pin" className="block text-xs font-semibold text-[#0B2E3A]">
                  6-Digit Security PIN
                </label>
                <input
                  id="rem-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={mobilePin}
                  onChange={(e) => setMobilePin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                  className="w-full h-12 px-4 rounded-xl border border-[#E2E9ED] bg-[#F5F8FA] text-sm font-mono-num tracking-[0.3em]"
                />
              </div>

              <button
                type="submit"
                disabled={mobileLoading}
                className="px-6 h-12 rounded-xl bg-[#F47B4C] hover:bg-[#E0683A] text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {mobileLoading ? 'Approving...' : 'Approve & Unlock Desktop'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
