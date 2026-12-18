import { useState, type FormEvent } from 'react';
import { CheckCircle2, CreditCard, ShieldAlert, X } from 'lucide-react';
import { apiClient } from '../lib/apiClient.ts';
import type { Translations } from '../i18n.ts';
import { PinBoxesInput, PremiumInput } from './PremiumControls.tsx';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B2E3A]/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-recovery-title"
    >
      <div className="w-full max-w-md bv-card p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E6F6F8] flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 text-[#0E5A6E]" />
            </div>
            <h3 id="pin-recovery-title" className="text-lg font-bold text-[#0B2E3A]">
              {t.resetPinTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PIN recovery modal"
            className="p-2 rounded-xl text-[#5B7280] hover:bg-[#F2F6F8]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#5B7280] leading-relaxed">
          Enter the exact 13-digit CNIC registered to <span className="font-semibold text-[#0B2E3A]">{identifier}</span>. Mismatched CNIC attempts are blocked and logged.
        </p>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#FDF0F0] border border-[#D93F3F]/30 text-xs font-medium text-[#D93F3F]">
            {error}
          </div>
        )}

        {doneMsg && (
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#E8F8F0] border border-[#1E9E6A]/30 text-xs font-medium text-[#1E9E6A]">
            <CheckCircle2 className="w-4 h-4" />
            <span>{doneMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <PremiumInput
            id="rec-cnic"
            label={t.cnicVerifyLabel}
            required
            mono
            value={cnic}
            onChange={(val) => setCnic(formatCnic(val))}
            placeholder="35202-1234567-1"
            icon={<CreditCard className="w-4 h-4" />}
          />

          <PinBoxesInput
            id="rec-new-pin"
            label={t.newPinLabel}
            required
            value={newPin}
            onChange={setNewPin}
          />

          <PinBoxesInput
            id="rec-confirm-pin"
            label={t.confirmNewPinLabel}
            required
            value={confirmNewPin}
            onChange={setConfirmNewPin}
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-11 rounded-xl border border-[#DBE4EA] text-xs font-semibold text-[#5B7280] hover:bg-[#F2F6F8]"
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
