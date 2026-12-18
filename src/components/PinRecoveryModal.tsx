import { useState, type FormEvent } from 'react';
import { ShieldAlert, X, CheckCircle2 } from 'lucide-react';
import { apiClient } from '../lib/apiClient.ts';
import type { Translations } from '../i18n.ts';

interface PinRecoveryModalProps {
  identifier: string;
  t: Translations;
  onClose: () => void;
  onSuccess: () => void;
}

export function PinRecoveryModal({ identifier, t, onClose, onSuccess }: PinRecoveryModalProps) {
  const [cnic, setCnic] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function formatCnic(v: string): string {
    const d = v.replace(/\D/g, '').slice(0, 13);
    if (d.length <= 5) return d;
    if (d.length <= 12) return `${d.slice(0, 5)}-${d.slice(5)}`;
    return `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}`;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient.resetPinWithCnic({
        identifier,
        cnic,
        newPin,
        confirmNewPin,
        platform: 'web',
      });
      setDoneMsg(res.message);
      window.setTimeout(() => onSuccess(), 1100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CNIC verification failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2E3A]/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-recovery-title"
    >
      <div className="w-full max-w-md bg-white border border-[#E2E9ED] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#0E5A6E]" />
            <h3 id="pin-recovery-title" className="text-lg font-bold text-[#0B2E3A]">
              {t.resetPinTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PIN recovery modal"
            className="p-1.5 rounded-lg text-[#5B7280] hover:bg-[#F5F8FA]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#5B7280]">
          Enter the exact 13-digit CNIC registered to <span className="font-semibold text-[#0B2E3A]">{identifier}</span>. Mismatched CNIC attempts are blocked and logged.
        </p>

        {error && (
          <div className="px-3 py-2.5 rounded-xl bg-[#FDF0F0] border border-[#D93F3F]/30 text-xs font-medium text-[#D93F3F]">
            {error}
          </div>
        )}

        {doneMsg && (
          <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#E8F8F0] border border-[#1E9E6A]/30 text-xs font-medium text-[#1E9E6A]">
            <CheckCircle2 className="w-4 h-4" />
            <span>{doneMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="rec-cnic" className="block text-xs font-semibold text-[#0B2E3A]">
              {t.cnicVerifyLabel}
            </label>
            <input
              id="rec-cnic"
              type="text"
              required
              value={cnic}
              onChange={(e) => setCnic(formatCnic(e.target.value))}
              placeholder="35202-1234567-1"
              className="w-full h-11 px-3.5 rounded-xl border border-[#E2E9ED] bg-[#F5F8FA] focus:bg-white focus:border-[#22B3BF] focus:outline-none text-sm font-mono-num"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="rec-new-pin" className="block text-xs font-semibold text-[#0B2E3A]">
              {t.newPinLabel}
            </label>
            <input
              id="rec-new-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full h-11 px-3.5 rounded-xl border border-[#E2E9ED] bg-[#F5F8FA] focus:bg-white focus:border-[#22B3BF] focus:outline-none text-sm font-mono-num tracking-[0.25em]"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="rec-confirm-pin" className="block text-xs font-semibold text-[#0B2E3A]">
              {t.confirmNewPinLabel}
            </label>
            <input
              id="rec-confirm-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={confirmNewPin}
              onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="••••••"
              className="w-full h-11 px-3.5 rounded-xl border border-[#E2E9ED] bg-[#F5F8FA] focus:bg-white focus:border-[#22B3BF] focus:outline-none text-sm font-mono-num tracking-[0.25em]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-11 rounded-xl border border-[#E2E9ED] text-xs font-semibold text-[#5B7280] hover:bg-[#F5F8FA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 h-11 rounded-xl bg-[#0E5A6E] hover:bg-[#0B4757] text-white text-xs font-semibold disabled:opacity-60"
            >
              {loading ? 'Verifying CNIC...' : 'Verify CNIC & Update PIN'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
