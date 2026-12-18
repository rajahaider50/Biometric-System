import { useState, type FormEvent } from 'react';
import { ArrowLeft, Fingerprint, KeyRound, ScanFace, Smartphone, UserCheck } from 'lucide-react';
import { apiClient } from '../lib/apiClient.ts';
import { validatePin } from '../lib/biometricMath.ts';
import type { BiometricModality, SafeUser } from '../server/vaultStore.ts';
import type { Lang, Translations } from '../i18n.ts';
import { FaceScanner } from './FaceScanner.tsx';
import { FingerScanner } from './FingerScanner.tsx';
import { PinRecoveryModal } from './PinRecoveryModal.tsx';
import { PinBoxesInput, PremiumInput } from './PremiumControls.tsx';

interface LoginFlowProps {
  lang: Lang;
  t: Translations;
  onAuthenticated: (user: SafeUser, token: string) => void;
  onGoRemote: () => void;
}

type LoginStage = 'identify' | 'select_method' | 'biometric' | 'pin';

export function LoginFlow({ lang, t, onAuthenticated, onGoRemote }: LoginFlowProps) {
  const [stage, setStage] = useState<LoginStage>('identify');
  const [identifier, setIdentifier] = useState('');
  const [account, setAccount] = useState<SafeUser | null>(null);
  const [selectedModality, setSelectedModality] = useState<BiometricModality | null>(null);
  const [challengeToken, setChallengeToken] = useState<string>('');
  const [matchScore, setMatchScore] = useState<number | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showForgotPin, setShowForgotPin] = useState(false);

  async function handleLookup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!identifier.trim()) {
      setError('Enter your Username, Phone Number, or CNIC.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.lookupAccount(identifier.trim());
      setAccount(res.account);
      setStage('select_method');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account lookup failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleSelectMethod(modality: BiometricModality) {
    setError(null);
    setSelectedModality(modality);
    setStage('biometric');
  }

  async function handleBiometricCaptured(embedding: number[]) {
    if (!selectedModality) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient.verifyBiometric({
        identifier: identifier.trim(),
        modality: selectedModality,
        embedding,
        platform: 'web',
      });
      setChallengeToken(res.challengeToken);
      setMatchScore(res.score);
      setStage('pin');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Biometric mismatch. Only the registered account owner may proceed.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handlePinSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!validatePin(pin)) {
      setError('Enter your 6-digit security PIN.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.verifyPin({
        challengeToken,
        pin,
        platform: 'web',
        deviceName: 'Chrome Web Session',
      });
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PIN verification failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {error && (
        <div
          role="alert"
          className="px-4 py-3.5 rounded-2xl bg-[#FDF0F0] border border-[#D93F3F]/30 text-sm text-[#D93F3F] font-medium"
        >
          {error}
        </div>
      )}

      {stage === 'identify' && (
        <form onSubmit={handleLookup} className="bv-card p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-[#0B2E3A]">{t.loginTitle}</h2>
            <p className="text-sm text-[#5B7280] mt-1">{t.loginSubtitle}</p>
          </div>

          <PremiumInput
            id="login-identifier"
            label={t.identifierLabel}
            required
            value={identifier}
            onChange={setIdentifier}
            placeholder="ali_raza  /  03001234567  /  35202-1234567-1"
            icon={<UserCheck className="w-4 h-4" />}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onGoRemote}
              className="inline-flex items-center gap-2 px-4 h-12 rounded-xl border border-[#DBE4EA] bg-[#F7FAFC] text-[#0E5A6E] text-sm font-semibold hover:bg-[#E6F6F8] transition-colors whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4" />
              <span>{t.remoteOption}</span>
            </button>

            <button
              type="submit"
              disabled={loading}
              className="px-6 h-12 rounded-xl bg-[#F47B4C] hover:bg-[#E0683A] text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.99] disabled:opacity-60 whitespace-nowrap"
            >
              {loading ? 'Searching...' : t.findAccount}
            </button>
          </div>
        </form>
      )}

      {stage === 'select_method' && account && (
        <div className="bv-card p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-[#E2E9ED] pb-4">
            <div>
              <p className="text-xs font-medium text-[#5B7280]">Account Located</p>
              <h3 className="text-xl font-bold text-[#0B2E3A]">
                {account.username}{' '}
                <span className="font-mono-num text-sm font-normal text-[#5B7280]">· {account.maskedCnic}</span>
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setStage('identify')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E5A6E] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Change Account</span>
            </button>
          </div>

          <p className="text-sm font-semibold text-[#0B2E3A]">{t.chooseOneBiometric}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => handleSelectMethod('face')}
              className="flex flex-col items-start gap-3 p-5 rounded-2xl border-[1.5px] border-[#DBE4EA] bg-[#F7FAFC] hover:bg-[#E6F6F8] hover:border-[#22B3BF] text-left transition-all"
            >
              <div className="w-12 h-12 rounded-xl bg-white border border-[#DBE4EA] flex items-center justify-center shadow-xs">
                <ScanFace className="w-6 h-6 text-[#0E5A6E]" />
              </div>
              <div>
                <p className="text-base font-bold text-[#0B2E3A]">{t.faceOption}</p>
                <p className="text-xs text-[#5B7280] mt-1">Verify live face liveness against stored vault vector.</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelectMethod('finger')}
              className="flex flex-col items-start gap-3 p-5 rounded-2xl border-[1.5px] border-[#DBE4EA] bg-[#F7FAFC] hover:bg-[#E6F6F8] hover:border-[#22B3BF] text-left transition-all"
            >
              <div className="w-12 h-12 rounded-xl bg-white border border-[#DBE4EA] flex items-center justify-center shadow-xs">
                <Fingerprint className="w-6 h-6 text-[#0E5A6E]" />
              </div>
              <div>
                <p className="text-base font-bold text-[#0B2E3A]">{t.fingerOption}</p>
                <p className="text-xs text-[#5B7280] mt-1">Calibrate fingers inside guide to 0.00 focus lock with torch.</p>
              </div>
            </button>
          </div>
        </div>
      )}

      {stage === 'biometric' && selectedModality === 'face' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setStage('select_method')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E5A6E] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Biometric Selection</span>
          </button>
          <FaceScanner
            mode="verify"
            lang={lang}
            t={t}
            onComplete={(res) => handleBiometricCaptured(res.embedding)}
            onSwitchToRemote={onGoRemote}
          />
        </div>
      )}

      {stage === 'biometric' && selectedModality === 'finger' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setStage('select_method')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E5A6E] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Biometric Selection</span>
          </button>
          <FingerScanner
            mode="verify"
            deviceProfile="mobile"
            lang={lang}
            t={t}
            onComplete={(res) => handleBiometricCaptured(res.primaryVector)}
            onSwitchToRemote={onGoRemote}
          />
        </div>
      )}

      {stage === 'pin' && account && (
        <form onSubmit={handlePinSubmit} className="bv-card p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-[#E2E9ED] pb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#E8F8F0] flex items-center justify-center">
                <KeyRound className="w-5 h-5 text-[#1E9E6A]" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#0B2E3A]">{t.enterPinTitle}</h3>
                <p className="text-xs text-[#5B7280]">
                  Biometric verified ({account.username} · Match score{' '}
                  <span className="font-mono-num font-semibold text-[#1E9E6A]">
                    {matchScore ? `${Math.round(matchScore * 100)}%` : 'OK'}
                  </span>
                  )
                </p>
              </div>
            </div>
          </div>

          <PinBoxesInput
            id="login-pin"
            label="6-Digit Security PIN"
            required
            autoFocus
            value={pin}
            onChange={setPin}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowForgotPin(true)}
              className="text-xs font-semibold text-[#0E5A6E] hover:underline"
            >
              {t.forgotPin}
            </button>

            <button
              type="submit"
              disabled={loading}
              className="px-6 h-12 rounded-xl bg-[#F47B4C] hover:bg-[#E0683A] text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.99] disabled:opacity-60 whitespace-nowrap"
            >
              {loading ? 'Verifying...' : t.verifyAndUnlock}
            </button>
          </div>
        </form>
      )}

      {showForgotPin && (
        <PinRecoveryModal
          identifier={identifier}
          t={t}
          onClose={() => setShowForgotPin(false)}
          onSuccess={() => {
            setShowForgotPin(false);
            setPin('');
            setError(null);
          }}
        />
      )}
    </div>
  );
}
