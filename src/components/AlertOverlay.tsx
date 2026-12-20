import React, { useEffect, useState } from 'react';
import { BellRing, Flashlight, Smartphone, Square, Volume2 } from 'lucide-react';
import { ActiveAlertInfo } from '../types';

interface AlertOverlayProps {
  alert: ActiveAlertInfo;
  flashOn: boolean;
  screenFlashEnabled: boolean;
  torchStatus: 'active' | 'unsupported' | 'denied' | 'off';
  vibrationEnabled: boolean;
  autoStopSeconds: number;
  onStop: () => void;
}

export const AlertOverlay: React.FC<AlertOverlayProps> = ({
  alert,
  flashOn,
  screenFlashEnabled,
  torchStatus,
  vibrationEnabled,
  autoStopSeconds,
  onStop,
}) => {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const update = () => {
      setElapsedSec(Math.floor((Date.now() - alert.startedAt) / 1000));
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [alert.startedAt]);

  const strobeLight = screenFlashEnabled && flashOn;
  const remaining = autoStopSeconds > 0 ? Math.max(0, autoStopSeconds - elapsedSec) : null;

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alert-overlay-title"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-10 transition-colors duration-75 ${
        strobeLight
          ? 'bg-white text-[#111318]'
          : 'bg-[#111318] text-white'
      }`}
    >
      <div className="flex w-full max-w-lg items-center justify-between text-xs font-medium">
        <span className={strobeLight ? 'text-[#4B5362]' : 'text-[#9CA3AF]'}>
          {alert.source === 'voice'
            ? 'Voice trigger'
            : alert.source === 'clap'
              ? 'Clap trigger'
              : 'Manual test'}
        </span>
        <span className={`font-mono tabular-nums ${strobeLight ? 'text-[#111318]' : 'text-white'}`}>
          {formatTime(elapsedSec)}
          {remaining !== null ? ` · Auto-stop ${remaining}s` : ''}
        </span>
      </div>

      <div className="flex flex-col items-center text-center">
        <div
          className={`flex h-28 w-28 items-center justify-center rounded-full transition-colors ${
            strobeLight ? 'bg-[#E54823] text-white' : 'bg-[#E54823] text-white'
          } ${vibrationEnabled ? 'animate-alert-shake' : ''}`}
        >
          <BellRing className="h-12 w-12" aria-hidden="true" />
        </div>

        <h1
          id="alert-overlay-title"
          className="font-display mt-8 text-4xl font-bold tracking-tight sm:text-5xl"
          style={{ textWrap: 'balance' }}
        >
          Your phone is here
        </h1>

        <p
          className={`mt-3 max-w-md text-base sm:text-lg ${
            strobeLight ? 'text-[#374151]' : 'text-[#D1D5DB]'
          }`}
        >
          {alert.detail}
        </p>

        <div
          className={`mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium ${
            strobeLight ? 'text-[#4B5362]' : 'text-[#9CA3AF]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            Tone ringing
          </span>
          {vibrationEnabled && (
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              Vibrating
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Flashlight className="h-3.5 w-3.5" aria-hidden="true" />
            {torchStatus === 'active'
              ? 'LED torch flashing'
              : screenFlashEnabled
                ? 'Screen strobe flashing'
                : 'Flash off'}
          </span>
        </div>
      </div>

      <div className="w-full max-w-sm pb-safe">
        <button
          type="button"
          onClick={onStop}
          autoFocus
          className={`inline-flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl px-6 py-4 text-base font-semibold shadow-lg transition-transform active:scale-[0.98] ${
            strobeLight
              ? 'bg-[#111318] text-white hover:bg-[#232730]'
              : 'bg-white text-[#111318] hover:bg-[#F3F4F6]'
          }`}
        >
          <Square className="h-5 w-5 fill-current" aria-hidden="true" />
          <span>I Found My Phone — Stop</span>
        </button>
      </div>
    </div>
  );
};
