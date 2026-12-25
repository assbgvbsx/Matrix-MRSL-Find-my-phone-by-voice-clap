import React from 'react';
import { ShieldCheck, Siren } from 'lucide-react';

interface CollisionCountdownOverlayProps {
  secondsLeft: number;
  onCancel: () => void;
  onTriggerNow: () => void;
}

/**
 * Calm safety prompt shown when Car Collision Detection senses a sudden high-G impact.
 * Gives the user 15 seconds to dismiss a false bump before firing the SOS beacon.
 */
export const CollisionCountdownOverlay: React.FC<CollisionCountdownOverlayProps> = ({
  secondsLeft,
  onCancel,
  onTriggerNow,
}) => {
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="collision-title"
      className="fixed inset-0 z-[55] flex items-center justify-center bg-[#160B09]/95 p-6 text-white backdrop-blur-sm"
    >
      <div className="w-full max-w-sm space-y-6 rounded-3xl border border-white/15 bg-[#1F1210] p-7 text-center shadow-2xl">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#E54823]/20 ring-2 ring-[#E54823]">
          <span className="font-display text-3xl font-bold tabular-nums text-white">
            {secondsLeft}
          </span>
        </div>

        <div>
          <h2 id="collision-title" className="font-display text-2xl font-bold text-white">
            Are you OK?
          </h2>
          <p className="mt-2 text-sm text-white/75">
            A hard impact was detected. SOS siren and emergency beacon will trigger automatically in {secondsLeft}s.
          </p>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 text-base font-semibold text-[#111318] transition-colors hover:bg-[#ECEFF3]"
          >
            <ShieldCheck className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <span>I&apos;m OK — Cancel SOS</span>
          </button>

          <button
            type="button"
            onClick={onTriggerNow}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#C63614] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#A62B0F]"
          >
            <Siren className="h-4 w-4" aria-hidden="true" />
            <span>Send SOS Now</span>
          </button>
        </div>
      </div>
    </div>
  );
};
