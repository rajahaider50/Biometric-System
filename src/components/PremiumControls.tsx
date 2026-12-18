import { useRef, useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import appLogoImg from '../assets/images/biovault_app_icon_1797609113811.jpg';

export function BioVaultBrandMark({ size = 36 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-xl overflow-hidden shrink-0 border border-[#0E5A6E]/20 shadow-xs bg-[#0E5A6E]"
    >
      <img
        src={appLogoImg}
        alt="BioVault emblem"
        className="w-full h-full object-cover scale-110"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}

interface PremiumInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'text' | 'tel' | 'email' | 'password' | 'url';
  placeholder?: string;
  required?: boolean;
  mono?: boolean;
  maxLength?: number;
  icon?: ReactNode;
  trailing?: ReactNode;
}

export function PremiumInput({
  id,
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  required,
  mono,
  maxLength,
  icon,
  trailing,
}: PremiumInputProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-[#0B2E3A] tracking-tight">
        {label}
        {required ? <span className="text-[#F47B4C] ms-1">*</span> : null}
      </label>
      <div className="bv-field-shell">
        {icon && <span className="text-[#5B7280] shrink-0">{icon}</span>}
        <input
          id={id}
          type={type}
          required={required}
          maxLength={maxLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full bg-transparent text-sm text-[#0B2E3A] placeholder:text-[#8FA1AB] focus:outline-none ${
            mono ? 'font-mono-num' : ''
          }`}
        />
        {trailing}
      </div>
    </div>
  );
}

interface PinBoxesInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  autoFocus?: boolean;
}

export function PinBoxesInput({
  id,
  label,
  value,
  onChange,
  required,
  autoFocus,
}: PinBoxesInputProps) {
  const [reveal, setReveal] = useState(false);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  function handleCellChange(idx: number, raw: string) {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = digits.map((d, i) => (i === idx ? '' : d)).join('');
      onChange(next);
      return;
    }

    if (clean.length > 1) {
      const merged = (value + clean).replace(/\D/g, '').slice(0, 6);
      onChange(merged);
      const focusIdx = Math.min(5, merged.length);
      inputsRef.current[focusIdx]?.focus();
      return;
    }

    const nextArr = [...digits];
    nextArr[idx] = clean;
    onChange(nextArr.join('').slice(0, 6));
    if (idx < 5) {
      inputsRef.current[idx + 1]?.focus();
    }
  }

  function handleKeyDown(idx: number, key: string) {
    if (key === 'Backspace' && !digits[idx] && idx > 0) {
      const nextArr = [...digits];
      nextArr[idx - 1] = '';
      onChange(nextArr.join(''));
      inputsRef.current[idx - 1]?.focus();
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={`${id}-0`} className="block text-xs font-semibold text-[#0B2E3A]">
          {label}
          {required ? <span className="text-[#F47B4C] ms-1">*</span> : null}
        </label>
        <button
          type="button"
          onClick={() => setReveal((r) => !r)}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E5A6E] hover:text-[#22B3BF]"
        >
          {reveal ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span>{reveal ? 'Hide' : 'Show'}</span>
        </button>
      </div>

      <div className="grid grid-cols-6 gap-2 sm:gap-2.5" dir="ltr">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            id={idx === 0 ? `${id}-0` : `${id}-${idx}`}
            ref={(el) => {
              inputsRef.current[idx] = el;
            }}
            type={reveal ? 'text' : 'password'}
            inputMode="numeric"
            maxLength={6}
            autoFocus={autoFocus && idx === 0}
            aria-label={`${label} digit ${idx + 1}`}
            value={digit}
            onChange={(e) => handleCellChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e.key)}
            className={`h-12 w-full text-center font-mono-num text-lg font-bold rounded-xl border-[1.5px] transition-all focus:outline-none ${
              digit
                ? 'bg-[#E6F6F8]/80 border-[#0E5A6E]/65 text-[#0B2E3A]'
                : 'bg-[#F7FAFC] border-[#CBD8DF] text-[#0B2E3A]'
            } focus:bg-white focus:border-[#22B3BF] focus:ring-4 focus:ring-[#22B3BF]/15`}
          />
        ))}
      </div>
    </div>
  );
}
