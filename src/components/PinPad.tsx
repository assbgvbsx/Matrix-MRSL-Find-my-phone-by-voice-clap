import React, { useEffect, useState } from 'react';
import { Delete } from 'lucide-react';

interface PinPadProps {
  title: string;
  subtitle?: string;
  minLength?: number;
  maxLength?: number;
  error?: string | null;
  submitLabel?: string;
  inverted?: boolean;
  onSubmit: (pin: string) => void | Promise<void>;
  onCancel?: () => void;
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const PinPad: React.FC<PinPadProps> = ({
  title,
  subtitle,
  minLength = 4,
  maxLength = 6,
  error,
  submitLabel = 'Confirm',
  inverted = false,
  onSubmit,
  onCancel,
}) => {
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const append = (digit: string) => {
    setPin((prev) => (prev.length >= maxLength ? prev : prev + digit));
  };

  const removeLast = () => {
    setPin((prev) => prev.slice(0, -1));
  };

  const handleConfirm = async () => {
    if (pin.length < minLength || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(pin);
      setPin('');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^\d$/.test(e.key)) {
        append(e.key);
      } else if (e.key === 'Backspace') {
        removeLast();
      } else if (e.key === 'Enter' && pin.length >= minLength && !submitting) {
        void handleConfirm();
      } else if (e.key === 'Escape' && onCancel) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const dotFilledClass = 'bg-[#E54823] border-[#E54823]';
  const dotEmptyClass = inverted
    ? 'border-white/35 bg-transparent'
    : 'border-[#C8CDD6] dark:border-[#3A4150] bg-transparent';
  const keyClass = inverted
    ? 'bg-white/10 text-white hover:bg-white/20 active:scale-[0.97]'
    : 'bg-[#F2F4F7] text-[#111318] hover:bg-[#E5E8EE] active:scale-[0.97] dark:bg-[#232833] dark:text-white dark:hover:bg-[#2E3442]';

  return (
    <div className="mx-auto w-full max-w-[290px] text-center">
      <h3
        className={`font-display text-lg font-semibold ${
          inverted ? 'text-white' : 'text-[#111318] dark:text-white'
        }`}
      >
        {title}
      </h3>
      {subtitle && (
        <p
          className={`mt-1 text-xs ${
            inverted ? 'text-white/75' : 'text-[#6B7280] dark:text-[#9CA3AF]'
          }`}
        >
          {subtitle}
        </p>
      )}

      {/* Masked PIN dots */}
      <div
        className="mt-5 flex items-center justify-center gap-3"
        aria-label={`${pin.length} digits entered`}
      >
        {Array.from({ length: maxLength }).map((_, idx) => (
          <span
            key={idx}
            className={`h-3.5 w-3.5 rounded-full border-2 transition-colors ${
              idx < pin.length ? dotFilledClass : dotEmptyClass
            }`}
          />
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className={`mt-3 text-xs font-medium ${
            inverted ? 'text-[#FCA997]' : 'text-[#C63614] dark:text-[#FCA997]'
          }`}
        >
          {error}
        </p>
      )}

      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {DIGITS.map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => append(digit)}
            className={`min-h-[52px] rounded-2xl font-mono text-lg font-medium tabular-nums transition-all ${keyClass}`}
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPin('')}
          className={`min-h-[52px] rounded-2xl text-xs font-medium transition-all ${keyClass}`}
        >
          Clear
        </button>
        <button
          type="button"
          onClick={() => append('0')}
          className={`min-h-[52px] rounded-2xl font-mono text-lg font-medium tabular-nums transition-all ${keyClass}`}
        >
          0
        </button>
        <button
          type="button"
          onClick={removeLast}
          aria-label="Delete last digit"
          className={`flex min-h-[52px] items-center justify-center rounded-2xl transition-all ${keyClass}`}
        >
          <Delete className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          disabled={pin.length < minLength || submitting}
          onClick={() => void handleConfirm()}
          className={`min-h-[46px] w-full rounded-xl text-sm font-semibold transition-colors disabled:opacity-40 ${
            inverted
              ? 'bg-white text-[#111318] hover:bg-[#F3F4F6]'
              : 'bg-[#111318] text-white hover:bg-[#232833] dark:bg-white dark:text-[#111318]'
          }`}
        >
          {submitting ? 'Checking...' : submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className={`min-h-[40px] w-full rounded-xl text-xs font-medium ${
              inverted
                ? 'text-white/80 hover:text-white'
                : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF] dark:hover:text-white'
            }`}
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
};
