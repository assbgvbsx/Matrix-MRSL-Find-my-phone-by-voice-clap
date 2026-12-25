import React, { useRef, useState } from 'react';
import { BluetoothOff, Plane, WifiOff } from 'lucide-react';
import { verifyPin } from '../lib/security';
import { PinVerifier } from '../types';
import { PinPad } from './PinPad';

interface FakeAirplaneOverlayProps {
  pinVerifier: PinVerifier | null;
  duressPinVerifier?: PinVerifier | null;
  onExit: () => void;
  onDuressTriggered?: (context: string) => void;
  onWrongPin?: (attempts: number) => void;
}

/**
 * Decoy Android-style Airplane Mode screen inspired by anti-theft security suites.
 * Visually shows Airplane mode active while PingBack continues guarding silently underneath.
 * Triple-tap the top-left corner to exit (PIN protected if configured; supports Duress PIN).
 */
export const FakeAirplaneOverlay: React.FC<FakeAirplaneOverlayProps> = ({
  pinVerifier,
  duressPinVerifier = null,
  onExit,
  onDuressTriggered,
  onWrongPin,
}) => {
  const [phase, setPhase] = useState<'decoy' | 'pin'>('decoy');
  const [pinError, setPinError] = useState<string | null>(null);
  const [nowText] = useState(() =>
    new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  );
  const wrongCountRef = useRef(0);
  const tapTimesRef = useRef<number[]>([]);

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
      onDuressTriggered?.('Duress PIN entered on Fake Airplane Mode decoy');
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
      aria-label="Decoy airplane mode screen"
      className="fixed inset-0 z-[60] flex flex-col bg-[#080A0E] text-white select-none"
    >
      {/* Hidden top-left triple-tap exit zone */}
      <button
        type="button"
        onClick={handleCornerTap}
        aria-label="Exit decoy airplane mode screen (triple tap)"
        className="fixed top-0 left-0 z-10 h-24 w-24 cursor-default bg-transparent focus:outline-none"
      />

      {phase === 'decoy' ? (
        <>
          {/* Realistic decoy status bar */}
          <div className="flex items-center justify-between px-6 pt-6 pb-4 text-sm text-white/80">
            <span className="font-mono tabular-nums">{nowText}</span>
            <div className="flex items-center gap-2.5 text-white/75">
              <Plane className="h-4 w-4" aria-hidden="true" />
              <WifiOff className="h-4 w-4 opacity-50" aria-hidden="true" />
              <BluetoothOff className="h-4 w-4 opacity-50" aria-hidden="true" />
            </div>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="grid w-full max-w-xs grid-cols-2 gap-3 rounded-3xl border border-white/10 bg-[#14171F] p-5">
              <div className="col-span-2 flex items-center gap-3 rounded-2xl bg-[#2563EB] px-4 py-4 text-left">
                <Plane className="h-6 w-6 shrink-0 text-white" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-white">Airplane mode</p>
                  <p className="text-xs text-white/80">On · No cellular service</p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-white/5 px-3.5 py-3 text-left text-white/50">
                <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium">Wi-Fi Off</span>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-white/5 px-3.5 py-3 text-left text-white/50">
                <BluetoothOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium">BT Off</span>
              </div>
            </div>
            <p className="mt-5 text-xs text-white/40">No network connection available</p>
          </div>
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center px-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#161920] p-6">
            <PinPad
              title="Unlock PingBack"
              subtitle="Enter your local PIN to leave decoy screen."
              submitLabel="Unlock"
              error={pinError}
              inverted
              onSubmit={handlePinSubmit}
              onCancel={() => {
                setPinError(null);
                setPhase('decoy');
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
