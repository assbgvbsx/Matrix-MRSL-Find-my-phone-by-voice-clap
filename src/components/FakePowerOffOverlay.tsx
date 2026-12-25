import React, { useEffect, useRef, useState } from 'react';
import { Power } from 'lucide-react';
import { verifyPin } from '../lib/security';
import { PinVerifier } from '../types';
import { PinPad } from './PinPad';

interface FakePowerOffOverlayProps {
  pinVerifier: PinVerifier | null;
  duressPinVerifier?: PinVerifier | null;
  onExit: () => void;
  onDuressTriggered?: (context: string) => void;
  onWrongPin?: (attempts: number) => void;
}

/**
 * Decoy shutdown screen inspired by anti-theft security apps.
 * Displays a brief "Powering off..." animation then dims to a quiet black screen
 * while PingBack stays silently armed underneath. Triple-tap the top-left corner to exit.
 */
export const FakePowerOffOverlay: React.FC<FakePowerOffOverlayProps> = ({
  pinVerifier,
  duressPinVerifier = null,
  onExit,
  onDuressTriggered,
  onWrongPin,
}) => {
  const [phase, setPhase] = useState<'shutting-down' | 'dark' | 'pin'>('shutting-down');
  const [pinError, setPinError] = useState<string | null>(null);
  const wrongCountRef = useRef(0);
  const tapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPhase('dark');
    }, 1800);
    return () => window.clearTimeout(timer);
  }, []);

  const handleCornerTap = () => {
    const now = Date.now();
    tapTimesRef.current = [...tapTimesRef.current.filter((t) => now - t < 1100), now];
    if (tapTimesRef.current.length >= 3) {
      tapTimesRef.current = [];
      if (pinVerifier || duressPinVerifier) {
        setPinError(null);
        setPhase('pin');
      } else {
        onExit();
      }
    }
  };

  const handlePinSubmit = async (pin: string) => {
    if (!pinVerifier && !duressPinVerifier) {
      onExit();
      return;
    }
    if (pinVerifier && (await verifyPin(pin, pinVerifier))) {
      wrongCountRef.current = 0;
      setPinError(null);
      onExit();
      return;
    }
    if (duressPinVerifier && (await verifyPin(pin, duressPinVerifier))) {
      wrongCountRef.current = 0;
      setPinError(null);
      onDuressTriggered?.('Duress PIN entered on Fake Power-Off decoy');
      onExit();
      return;
    }
    wrongCountRef.current += 1;
    setPinError('Incorrect PIN.');
    onWrongPin?.(wrongCountRef.current);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Decoy power off screen"
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black text-white select-none"
    >
      {/* Hidden top-left triple-tap exit zone */}
      <button
        type="button"
        onClick={handleCornerTap}
        aria-label="Exit decoy power off screen (triple tap)"
        className="fixed top-0 left-0 z-10 h-24 w-24 cursor-default bg-transparent focus:outline-none"
      />

      {phase === 'shutting-down' && (
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/20">
            <Power className="h-7 w-7 animate-pulse text-white/85" aria-hidden="true" />
          </div>
          <p className="font-display text-lg font-medium tracking-tight text-white/90">
            Powering off...
          </p>
        </div>
      )}

      {phase === 'pin' && (
        <div className="mx-4 w-full max-w-sm rounded-3xl bg-[#161920] p-6">
          <PinPad
            title="Unlock PingBack"
            subtitle="Enter your local PIN to leave decoy screen."
            submitLabel="Unlock"
            error={pinError}
            inverted
            onSubmit={handlePinSubmit}
            onCancel={() => {
              setPinError(null);
              setPhase('dark');
            }}
          />
        </div>
      )}
    </div>
  );
};
