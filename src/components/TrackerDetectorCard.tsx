import React, { useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  ExternalLink,
  Globe,
  Radar,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { buildTheftReport } from '../lib/imeiUtils';
import { isSafeExternalUrl } from '../lib/security';
import { DeviceIdentity, GpsSnapshot, RecoveryCard } from '../types';

const FIND_HUB_URL = 'https://www.google.com/android/find/';

interface TrackerDetectorCardProps {
  deviceIdentity: DeviceIdentity;
  gpsSnapshot: GpsSnapshot | null;
  recoveryCard: RecoveryCard;
  onTriggerTestBeacon: () => void;
}

/**
 * Recovery toolkit covering Tracker Detector guidance + live compass heading,
 * Website Control (Google Find Hub remote ring/lock/erase), and OTP & Privacy safety notes.
 */
export const TrackerDetectorCard: React.FC<TrackerDetectorCardProps> = ({
  deviceIdentity,
  gpsSnapshot,
  recoveryCard,
  onTriggerTestBeacon,
}) => {
  const [compassActive, setCompassActive] = useState(false);
  const [heading, setHeading] = useState<number | null>(null);
  const [compassNote, setCompassNote] = useState<string | null>(null);
  const [copiedPacket, setCopiedPacket] = useState(false);

  useEffect(() => {
    if (!compassActive) return;
    const handleOrientation = (e: DeviceOrientationEvent) => {
      const webkitHeading = (e as unknown as { webkitCompassHeading?: number }).webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setHeading(Math.round(webkitHeading));
      } else if (typeof e.alpha === 'number' && Number.isFinite(e.alpha)) {
        setHeading(Math.round((360 - e.alpha) % 360));
      }
    };
    window.addEventListener('deviceorientation', handleOrientation);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [compassActive]);

  const toggleCompass = async () => {
    setCompassNote(null);
    if (compassActive) {
      setCompassActive(false);
      setHeading(null);
      return;
    }
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setCompassNote('Compass sensor is not supported on this device.');
      return;
    }
    const devOri = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOri.requestPermission === 'function') {
      try {
        const res = await devOri.requestPermission();
        if (res !== 'granted') {
          setCompassNote('Orientation permission denied.');
          return;
        }
      } catch {
        setCompassNote('Could not request compass permission.');
        return;
      }
    }
    setCompassActive(true);
  };

  const getCardinal = (deg: number) => {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
  };

  const copyRecoveryPacket = async () => {
    const packet = buildTheftReport(deviceIdentity, gpsSnapshot, recoveryCard);
    try {
      await navigator.clipboard.writeText(packet);
      setCopiedPacket(true);
      window.setTimeout(() => setCopiedPacket(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            <Radar className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
            <span>Recovery toolkit &amp; safety extras</span>
          </div>
          <h2 className="font-display mt-1.5 text-xl font-semibold text-[#111318] dark:text-white">
            Tracker Detector, Website Control &amp; OTP Safety
          </h2>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* 1. Tracker Detector & Compass Helper */}
        <div className="flex flex-col justify-between rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
          <div>
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#111318] dark:text-white">
                Tracker Detector &amp; Compass
              </p>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
              Use the compass heading while searching locally and turn on Android&apos;s built-in <span className="font-medium text-[#111318] dark:text-white">Settings → Safety &amp; emergency → Unknown tracker alerts</span> to scan for Bluetooth tags.
            </p>
            {compassActive && (
              <p className="mt-3 font-mono text-lg font-semibold tabular-nums text-[#111318] dark:text-white">
                {heading !== null ? `${heading}° ${getCardinal(heading)}` : 'Waiting for sensor...'}
              </p>
            )}
            {compassNote && (
              <p className="mt-2 text-xs font-medium text-[#E54823]">{compassNote}</p>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void toggleCompass()}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                compassActive
                  ? 'bg-[#E54823] text-white'
                  : 'border border-[#D8DCE3] bg-white text-[#111318] hover:bg-[#ECEFF3] dark:border-[#2C313B] dark:bg-[#161920] dark:text-white'
              }`}
            >
              {compassActive ? 'Stop Compass' : 'Start Compass'}
            </button>
            <button
              type="button"
              onClick={onTriggerTestBeacon}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#111318] px-3 text-xs font-semibold text-white hover:bg-[#232833] whitespace-nowrap dark:bg-white dark:text-[#111318]"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ping Alarm</span>
            </button>
          </div>
        </div>

        {/* 2. Website Control & Remote Alarm */}
        <div className="flex flex-col justify-between rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
          <div>
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#111318] dark:text-white">
                Website Control &amp; Remote Ring
              </p>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
              To ring, lock, locate, or erase a missing Android phone from another device or laptop browser, use Google&apos;s official Find Hub portal—securely encrypted under your Google account.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {isSafeExternalUrl(FIND_HUB_URL) && (
              <a
                href={FIND_HUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#111318] px-3 text-xs font-semibold text-white hover:bg-[#232833] whitespace-nowrap dark:bg-white dark:text-[#111318]"
              >
                <span>Open Find Hub</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={() => void copyRecoveryPacket()}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D8DCE3] bg-white px-3 text-xs font-semibold text-[#111318] hover:bg-[#ECEFF3] whitespace-nowrap dark:border-[#2C313B] dark:bg-[#161920] dark:text-white"
            >
              {copiedPacket ? (
                <Check className="h-3.5 w-3.5 text-[#E54823]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedPacket ? 'Copied' : 'Copy Packet'}</span>
            </button>
          </div>
        </div>

        {/* 3. OTP & Accessibility Privacy Protection */}
        <div className="flex flex-col justify-between rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#111318] dark:text-white">
                OTP &amp; Family Privacy Protection
              </p>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
              <li>• Hide sensitive SMS/OTP previews on your lock screen in Android Notifications settings.</li>
              <li>• Enable SIM Card Lock PIN so thieves cannot move your SIM for banking OTPs.</li>
              <li>• Turn on Android Theft Detection Lock for automatic locking on snatch.</li>
            </ul>
          </div>
          <p className="mt-3 border-t border-[#E4E7EC] pt-2.5 text-[11px] text-[#6B7280] dark:border-[#242934] dark:text-[#9CA3AF]">
            Zero invasive Accessibility spying: all PingBack data stays 100% on your device.
          </p>
        </div>
      </div>
    </section>
  );
};
