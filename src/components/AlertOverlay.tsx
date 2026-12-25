import React, { useEffect, useRef, useState } from 'react';
import { BellRing, Flashlight, Lock, PhoneCall, Smartphone, Square, Volume2 } from 'lucide-react';
import { verifyPin } from '../lib/security';
import { ActiveAlertInfo, PinVerifier, RecoveryCard } from '../types';
import { PinPad } from './PinPad';

interface AlertOverlayProps {
  alert: ActiveAlertInfo;
  flashOn: boolean;
  screenFlashEnabled: boolean;
  torchStatus: 'active' | 'unsupported' | 'denied' | 'off';
  vibrationEnabled: boolean;
  autoStopSeconds: number;
  recoveryCard: RecoveryCard;
  pinVerifier: PinVerifier | null;
  duressPinVerifier?: PinVerifier | null;
  requirePinToStop: boolean;
  emergencyContact?: string;
  onDuressTriggered?: (context: string) => void;
  onWrongPin?: (attempts: number) => void;
  onStop: () => void;
}

export const AlertOverlay: React.FC<AlertOverlayProps> = ({
  alert,
  flashOn,
  screenFlashEnabled,
  torchStatus,
  vibrationEnabled,
  autoStopSeconds,
  recoveryCard,
  pinVerifier,
  duressPinVerifier = null,
  requirePinToStop,
  emergencyContact,
  onDuressTriggered,
  onWrongPin,
  onStop,
}) => {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showPinPad, setShowPinPad] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const wrongPinRef = useRef(0);

  useEffect(() => {
    const update = () => {
      setElapsedSec(Math.floor((Date.now() - alert.startedAt) / 1000));
    };
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [alert.startedAt]);

  // Pause flashing while typing PIN so digits are easy to read
  const strobeLight = screenFlashEnabled && flashOn && !showPinPad;
  const remaining = autoStopSeconds > 0 ? Math.max(0, autoStopSeconds - elapsedSec) : null;
  const needsPin = Boolean(requirePinToStop && pinVerifier);
  const hasRecoveryContent =
    recoveryCard.showOnAlert &&
    (recoveryCard.ownerName.trim() || recoveryCard.backupContact.trim() || recoveryCard.returnMessage.trim());

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleStopClick = () => {
    if (needsPin) {
      setShowPinPad(true);
      setPinError(null);
      return;
    }
    onStop();
  };

  const handlePinVerify = async (pin: string) => {
    if (!pinVerifier) {
      onStop();
      return;
    }
    const ok = await verifyPin(pin, pinVerifier);
    if (ok) {
      wrongPinRef.current = 0;
      setPinError(null);
      onStop();
      return;
    }
    if (duressPinVerifier && (await verifyPin(pin, duressPinVerifier))) {
      wrongPinRef.current = 0;
      setPinError(null);
      onDuressTriggered?.('Duress PIN entered to stop active alarm');
      onStop();
      return;
    }
    wrongPinRef.current += 1;
    setPinError('Incorrect PIN. Alert stays active.');
    onWrongPin?.(wrongPinRef.current);
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="alert-overlay-title"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between overflow-y-auto px-6 py-8 pt-safe pb-safe px-safe transition-colors duration-75 ${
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
              : alert.source === 'motion'
                ? 'Motion alarm'
                : alert.source === 'collision'
                  ? 'Collision SOS'
                  : alert.source === 'charger'
                    ? 'Charger alarm'
                    : alert.source === 'sos'
                      ? 'SOS Emergency'
                      : alert.source === 'intruder'
                        ? 'Intruder alert'
                        : alert.source === 'duress'
                          ? 'Duress alert'
                          : 'Manual test'}
        </span>
        <span className={`font-mono tabular-nums ${strobeLight ? 'text-[#111318]' : 'text-white'}`}>
          {formatTime(elapsedSec)}
          {remaining !== null ? ` · Auto-stop ${remaining}s` : ''}
        </span>
      </div>

      {showPinPad ? (
        <div className="my-6 w-full max-w-sm rounded-3xl bg-[#1C2029] p-6">
          <PinPad
            title="Enter PIN to stop alert"
            subtitle="PIN lock prevents others from silencing your phone."
            submitLabel="Silence Alert"
            error={pinError}
            inverted
            onSubmit={handlePinVerify}
            onCancel={() => {
              setShowPinPad(false);
              setPinError(null);
            }}
          />
        </div>
      ) : (
        <div className="my-6 flex flex-col items-center text-center">
          <div
            className={`flex h-24 w-24 items-center justify-center rounded-full bg-[#E54823] text-white ${
              vibrationEnabled ? 'animate-alert-shake' : ''
            }`}
          >
            <BellRing className="h-11 w-11" aria-hidden="true" />
          </div>

          <h1
            id="alert-overlay-title"
            className="font-display mt-6 text-4xl font-bold tracking-tight sm:text-5xl"
            style={{ textWrap: 'balance' }}
          >
            {alert.source === 'sos' || alert.source === 'collision'
              ? 'SOS Beacon Active'
              : alert.source === 'motion' || alert.source === 'charger' || alert.source === 'intruder'
                ? 'Security Alarm Active'
                : 'Your phone is here'}
          </h1>

          <p
            className={`mt-2.5 max-w-md text-base ${
              strobeLight ? 'text-[#374151]' : 'text-[#D1D5DB]'
            }`}
          >
            {alert.detail}
          </p>

          <div
            className={`mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium ${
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

          {hasRecoveryContent && (
            <div
              className={`mt-6 w-full max-w-md rounded-2xl border px-5 py-4 text-left text-sm ${
                strobeLight
                  ? 'border-[#E4E7EC] bg-[#F5F6F8] text-[#111318]'
                  : 'border-white/15 bg-white/10 text-white'
              }`}
            >
              {(recoveryCard.ownerName.trim() || recoveryCard.backupContact.trim()) && (
                <p className="text-xs font-semibold">
                  {recoveryCard.ownerName.trim() ? `Owner: ${recoveryCard.ownerName.trim()}` : 'Lost Phone Contact'}
                  {recoveryCard.backupContact.trim() ? ` · ${recoveryCard.backupContact.trim()}` : ''}
                </p>
              )}
              {recoveryCard.returnMessage.trim() && (
                <p
                  className={`mt-1 text-xs leading-relaxed ${
                    strobeLight ? 'text-[#374151]' : 'text-white/85'
                  }`}
                >
                  {recoveryCard.returnMessage.trim()}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex w-full max-w-sm flex-col gap-2.5 pb-safe">
        {!showPinPad &&
          (alert.source === 'sos' || alert.source === 'collision') &&
          emergencyContact?.replace(/[^+\d]/g, '') && (
            <a
              href={`tel:${emergencyContact.replace(/[^+\d]/g, '')}`}
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E54823] px-6 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#CC3D1C]"
            >
              <PhoneCall className="h-4 w-4" aria-hidden="true" />
              <span>Call Emergency Contact</span>
            </a>
          )}
        {!showPinPad && (
          <button
            type="button"
            onClick={handleStopClick}
            autoFocus
            className={`inline-flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl px-6 py-4 text-base font-semibold shadow-lg transition-transform active:scale-[0.98] ${
              strobeLight
                ? 'bg-[#111318] text-white hover:bg-[#232730]'
                : 'bg-white text-[#111318] hover:bg-[#F3F4F6]'
            }`}
          >
            {needsPin ? (
              <Lock className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Square className="h-5 w-5 fill-current" aria-hidden="true" />
            )}
            <span>{needsPin ? 'Enter PIN to Stop Alert' : 'Stop Alarm'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
