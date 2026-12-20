import React from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface VoiceConsentModalProps {
  onConfirm: () => void;
  onCancel: () => void;
}

export const VoiceConsentModal: React.FC<VoiceConsentModalProps> = ({
  onConfirm,
  onCancel,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-consent-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl dark:bg-[#161920]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#E54823]" aria-hidden="true" />
            <h2
              id="voice-consent-title"
              className="font-display text-lg font-semibold text-[#111318] dark:text-white"
            >
              Voice Recognition Privacy Notice
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close privacy notice"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#5A6270] hover:bg-[#F5F6F8] dark:text-[#9CA3AF] dark:hover:bg-[#232833]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#4B5362] dark:text-[#CBD5E1]">
          <p>
            <strong>Clap detection</strong> runs 100% offline inside your phone and never sends audio anywhere.
          </p>
          <p>
            Optional <strong>voice triggers</strong> (&quot;OK Google&quot;, &quot;phone&quot;, &quot;mobile&quot;) use your browser&apos;s built-in speech recognition, which may send spoken audio to your browser or device speech service (for example, Google Chrome&apos;s speech engine).
          </p>
          <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            PingBack never uploads or stores microphone audio on its own server or Google Gemini. You can turn voice triggers off or switch on Strict Offline Mode at any time.
          </p>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse">
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center rounded-xl bg-[#111318] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#232833] dark:bg-white dark:text-[#111318] dark:hover:bg-[#E5E7EB]"
          >
            Enable Voice Triggers
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center rounded-xl border border-[#D8DCE3] bg-white px-4 text-sm font-medium text-[#111318] transition-colors hover:bg-[#F5F6F8] dark:border-[#2C313B] dark:bg-[#1C2029] dark:text-[#F3F4F6] dark:hover:bg-[#252A36]"
          >
            Keep Offline Only
          </button>
        </div>
      </div>
    </div>
  );
};
