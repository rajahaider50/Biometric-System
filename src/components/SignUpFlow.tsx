import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Laptop,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';
import { apiClient } from '../lib/apiClient.ts';
import { normalizeCnic, normalizePhone, validatePin, validateUsername } from '../lib/biometricMath.ts';
import type { FingerTemplates, SafeUser } from '../server/vaultStore.ts';
import type { Lang, Translations } from '../i18n.ts';
import { FaceScanner } from './FaceScanner.tsx';
import { FingerScanner } from './FingerScanner.tsx';
import { PinBoxesInput, PremiumInput } from './PremiumControls.tsx';

interface SignUpFlowProps {
  lang: Lang;
  t: Translations;
  onAuthenticated: (user: SafeUser, token: string) => void;
}

type SignUpStep = 'info' | 'face' | 'finger' | 'submitting';

export function SignUpFlow({ lang, t, onAuthenticated }: SignUpFlowProps) {
  const [step, setStep] = useState<SignUpStep>('info');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [cnic, setCnic] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [deviceProfile, setDeviceProfile] = useState<'mobile' | 'desktop'>('mobile');

  const [faceEmbedding, setFaceEmbedding] = useState<number[]>([]);
  const [livenessScore, setLivenessScore] = useState<number>(0.97);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function formatCnicInput(value: string): string {
    const d = value.replace(/\D/g, '').slice(0, 13);
    if (d.length <= 5) return d;
    if (d.length <= 12) return `${d.slice(0, 5)}-${d.slice(5)}`;
    return `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}`;
  }

  async function handleInfoSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!validateUsername(username)) {
      setError('Username must be 3-32 characters (letters, numbers, _, ., -).');
      return;
    }
    if (!normalizePhone(phone)) {
      setError('Enter a valid phone number (e.g. 03001234567).');
      return;
    }
    if (!normalizeCnic(cnic)) {
      setError('CNIC must be 13 digits (XXXXX-XXXXXXX-X).');
      return;
    }
    if (!validatePin(pin)) {
      setError('Security PIN must be exactly 6 digits.');
      return;
    }
    if (pin !== confirmPin) {
      setError('6-digit PIN and Confirm PIN do not match.');
      return;
    }

    setLoading(true);
    try {
      const check = await apiClient.checkAvailability({ username, phone, cnic });
      if (!check.ok) {
        const firstErr = Object.values(check.errors)[0];
        setError(firstErr || 'Details already exist in vault.');
        return;
      }
      setStep('face');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to validate account details.');
    } finally {
      setLoading(false);
    }
  }

  function handleFaceDone(res: { embedding: number[]; livenessScore: number }) {
    setFaceEmbedding(res.embedding);
    setLivenessScore(res.livenessScore);
    setStep('finger');
  }

  async function handleFingerDone(res: { templates: FingerTemplates }) {
    setStep('submitting');
    setError(null);
    try {
      const registered = await apiClient.register({
        username: username.trim(),
        phone: phone.trim(),
        cnic: cnic.trim(),
        email: email.trim() || undefined,
        password: password.trim() || undefined,
        pin,
        confirmPin,
        faceEmbedding,
        fingerTemplates: res.templates,
        livenessScore,
        platform: deviceProfile === 'desktop' ? 'windows' : 'web',
        deviceName: deviceProfile === 'desktop' ? 'Desktop Workstation' : 'Chrome Mobile Terminal',
      });
      onAuthenticated(registered.user, registered.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
      setStep('info');
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Progress Steps */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { key: 'info', label: '01. Identity & PIN' },
          { key: 'face', label: '02. Face Liveness' },
          { key: 'finger', label: '03. Finger 0.00 Scan' },
        ].map((item, idx) => {
          const active = step === item.key;
          const passed =
            (item.key === 'info' && step !== 'info') ||
            (item.key === 'face' && (step === 'finger' || step === 'submitting')) ||
            (item.key === 'finger' && step === 'submitting');
          return (
            <div
              key={item.key}
              className={`flex items-center gap-2 px-4 py-3.5 rounded-2xl border text-xs sm:text-sm font-semibold transition-colors ${
                passed
                  ? 'bg-[#E8F8F0] border-[#1E9E6A]/35 text-[#1E9E6A]'
                  : active
                    ? 'bg-white border-[#22B3BF] text-[#0E5A6E] shadow-xs'
                    : 'bg-white/70 border-[#DBE4EA] text-[#8FA1AB]'
              }`}
            >
              {passed ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <span className="font-mono-num">{idx + 1}.</span>}
              <span className="truncate">{item.label}</span>
            </div>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3.5 rounded-2xl bg-[#FDF0F0] border border-[#D93F3F]/30 text-sm text-[#D93F3F] font-medium"
        >
          {error}
        </div>
      )}

      {step === 'info' && (
        <form onSubmit={handleInfoSubmit} className="bv-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E9ED] pb-5">
            <div>
              <h2 className="text-2xl font-bold text-[#0B2E3A]">{t.signUpTitle}</h2>
              <p className="text-sm text-[#5B7280] mt-1">{t.signUpSubtitle}</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F2F6F8] border border-[#DBE4EA] rounded-xl">
              <button
                type="button"
                onClick={() => setDeviceProfile('mobile')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  deviceProfile === 'mobile' ? 'bg-white text-[#0E5A6E] shadow-xs' : 'text-[#5B7280]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>4-Finger + Thumbs</span>
              </button>
              <button
                type="button"
                onClick={() => setDeviceProfile('desktop')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  deviceProfile === 'desktop' ? 'bg-white text-[#0E5A6E] shadow-xs' : 'text-[#5B7280]'
                }`}
              >
                <Laptop className="w-3.5 h-3.5" />
                <span>PC 5-Finger Hand</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <PremiumInput
              id="su-username"
              label={t.usernameLabel}
              required
              value={username}
              onChange={setUsername}
              placeholder="ali_raza"
              icon={<User className="w-4 h-4" />}
            />

            <PremiumInput
              id="su-phone"
              label={t.phoneLabel}
              type="tel"
              required
              mono
              value={phone}
              onChange={setPhone}
              placeholder="03001234567"
              icon={<Phone className="w-4 h-4" />}
            />

            <PremiumInput
              id="su-cnic"
              label={t.cnicLabel}
              required
              mono
              value={cnic}
              onChange={(val) => setCnic(formatCnicInput(val))}
              placeholder="35202-1234567-1"
              icon={<CreditCard className="w-4 h-4" />}
            />

            <PremiumInput
              id="su-email"
              label={t.emailLabel}
              type="email"
              value={email}
              onChange={setEmail}
              placeholder="name@domain.com"
              icon={<Mail className="w-4 h-4" />}
            />

            <div className="md:col-span-2">
              <PremiumInput
                id="su-password"
                label={t.passwordLabel}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={setPassword}
                placeholder="Optional backup recovery password"
                icon={<Lock className="w-4 h-4" />}
                trailing={
                  <button
                    type="button"
                    aria-label="Toggle password visibility"
                    onClick={() => setShowPassword((s) => !s)}
                    className="text-[#5B7280] hover:text-[#0E5A6E] p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />
            </div>

            <PinBoxesInput
              id="su-pin"
              label={t.pinLabel}
              required
              value={pin}
              onChange={setPin}
            />

            <PinBoxesInput
              id="su-confirm-pin"
              label={t.confirmPinLabel}
              required
              value={confirmPin}
              onChange={setConfirmPin}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#E2E9ED]">
            <div className="flex items-center gap-2 text-xs text-[#5B7280]">
              <ShieldCheck className="w-4 h-4 text-[#0E5A6E]" />
              <span>CNIC is masked in UI and protected via salted scrypt + HMAC hashes.</span>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-6 h-12 rounded-xl bg-[#F47B4C] hover:bg-[#E0683A] text-white text-sm font-semibold shadow-sm transition-all active:scale-[0.99] disabled:opacity-60 whitespace-nowrap"
            >
              <span>{loading ? 'Validating...' : t.continueToBiometrics}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {step === 'face' && (
        <FaceScanner mode="enroll" lang={lang} t={t} onComplete={handleFaceDone} />
      )}

      {step === 'finger' && (
        <FingerScanner
          mode="enroll"
          deviceProfile={deviceProfile}
          lang={lang}
          t={t}
          onComplete={handleFingerDone}
        />
      )}

      {step === 'submitting' && (
        <div className="bv-card p-10 text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-full border-3 border-[#22B3BF] border-t-transparent animate-spin" />
          <p className="text-base font-bold text-[#0B2E3A]">Encrypting & Storing Biometric Vault...</p>
          <p className="text-sm text-[#5B7280]">Hashing 6-digit PIN and registering identity templates.</p>
        </div>
      )}
    </div>
  );
}
