import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  Mic,
  Navigation,
  Square,
  Trash2,
} from 'lucide-react';
import { isAudioRecorderSupported } from '../lib/evidenceRecorder';
import { validateImei } from '../lib/imeiUtils';
import {
  AudioEvidenceClip,
  DeviceIdentity,
  GpsSnapshot,
  PinVerifier,
  PingBackSettings,
} from '../types';

interface EmergencyEvidenceCardProps {
  settings: PingBackSettings;
  deviceIdentity: DeviceIdentity;
  gpsSnapshot: GpsSnapshot | null;
  pinVerifier: PinVerifier | null;
  duressPinVerifier: PinVerifier | null;
  liveTracking: boolean;
  livePointsCount: number;
  liveGpsNote: string | null;
  evidenceClips: AudioEvidenceClip[];
  recordingAudio: boolean;
  recordingSeconds: number;
  audioNote: string | null;
  onToggleLiveTracking: () => void;
  onStartAudioRecording: () => void;
  onStopAudioRecording: () => void;
  onDeleteEvidenceClip: (id: string) => void;
  onClearEvidenceClips: () => void;
}

const ClipPlayer: React.FC<{
  clip: AudioEvidenceClip;
  onDelete: (id: string) => void;
}> = ({ clip, onDelete }) => {
  const url = useMemo(() => URL.createObjectURL(clip.blob), [clip.blob]);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [url]);

  return (
    <div className="space-y-2 rounded-xl border border-[#E4E7EC] bg-white p-3 dark:border-[#262B36] dark:bg-[#161920]">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-[#111318] dark:text-white">
            {clip.reason}
          </p>
          <p className="font-mono text-[11px] tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
            {new Date(clip.timestamp).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            · {clip.durationSec}s · Local only
          </p>
        </div>
        <button
          type="button"
          onClick={() => onDelete(clip.id)}
          aria-label="Delete audio clip"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:text-[#C63614] dark:text-[#9CA3AF]"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <audio src={url} controls preload="metadata" className="h-9 w-full" />
    </div>
  );
};

export const EmergencyEvidenceCard: React.FC<EmergencyEvidenceCardProps> = ({
  settings,
  deviceIdentity,
  gpsSnapshot,
  pinVerifier,
  duressPinVerifier,
  liveTracking,
  livePointsCount,
  liveGpsNote,
  evidenceClips,
  recordingAudio,
  recordingSeconds,
  audioNote,
  onToggleLiveTracking,
  onStartAudioRecording,
  onStopAudioRecording,
  onDeleteEvidenceClip,
  onClearEvidenceClips,
}) => {
  const [copiedLive, setCopiedLive] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const recorderSupported = isAudioRecorderSupported();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const hasValidImei = validateImei(deviceIdentity.imei1).state === 'valid';
  const flowSteps = [
    {
      label: 'Trusted contact added',
      done: settings.trustedContacts.length > 0 || Boolean(settings.emergencyContact.trim()),
    },
    { label: 'Local GPS saved', done: Boolean(gpsSnapshot) },
    { label: 'Valid IMEI 1 stored', done: hasValidImei },
    {
      label: 'PIN or Duress PIN active',
      done: Boolean(pinVerifier || duressPinVerifier),
    },
    {
      label: 'Anti-theft guard enabled',
      done:
        settings.motionAlarmEnabled ||
        settings.chargerAlarmEnabled ||
        settings.collisionAlarmEnabled ||
        settings.intruderSelfieEnabled,
    },
  ];
  const readyCount = flowSteps.filter((s) => s.done).length;

  const copyLatestMapLink = async () => {
    if (!gpsSnapshot) return;
    const text = `Live location: https://maps.google.com/?q=${gpsSnapshot.latitude},${gpsSnapshot.longitude} (±${gpsSnapshot.accuracyMeters}m)`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLive(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedLive(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8">
      {/* Simple Safety Flow progress header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#111318] dark:text-white">
            Safety Flow, Live GPS &amp; Audio Evidence
          </h2>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            Quick readiness check plus continuous on-device GPS watch and 15-second local audio clips.
          </p>
        </div>
        <span className="font-mono text-xs font-semibold tabular-nums text-[#E54823]">
          {readyCount}/5 steps ready
        </span>
      </div>

      {/* 5-step safety flow strip */}
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {flowSteps.map((step) => (
          <div
            key={step.label}
            className="flex items-center gap-2 rounded-xl bg-[#F5F6F8] px-3 py-2.5 text-xs dark:bg-[#0D0F13]"
          >
            {step.done ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
            ) : (
              <Circle className="h-4 w-4 shrink-0 text-[#9CA3AF]" aria-hidden="true" />
            )}
            <span
              className={
                step.done
                  ? 'font-medium text-[#111318] dark:text-white'
                  : 'text-[#6B7280] dark:text-[#9CA3AF]'
              }
            >
              {step.label}
            </span>
          </div>
        ))}
      </div>

      {/* Two tools side-by-side: Live Location Watch + Audio Evidence Recorder */}
      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Live Location Watch */}
        <div className="rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Navigation className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#111318] dark:text-white">
                  Live Location Watch
                </p>
              </div>
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                {liveTracking
                  ? `Tracking on-device (${livePointsCount} updates saved locally).`
                  : 'Continuously updates your last local GPS snapshot while PingBack is open. Never uploaded.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleLiveTracking}
              className={`inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                liveTracking
                  ? 'bg-[#E54823] text-white hover:bg-[#CC3D1C]'
                  : 'bg-[#111318] text-white hover:bg-[#232833] dark:bg-white dark:text-[#111318]'
              }`}
            >
              {liveTracking ? 'Stop Watch' : 'Start Live Watch'}
            </button>
          </div>

          {gpsSnapshot && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] pt-3 dark:border-[#242934]">
              <span className="font-mono text-xs tabular-nums text-[#374151] dark:text-[#CBD5E1]">
                {gpsSnapshot.latitude.toFixed(5)}, {gpsSnapshot.longitude.toFixed(5)} (±{gpsSnapshot.accuracyMeters}m)
              </span>
              <button
                type="button"
                onClick={() => void copyLatestMapLink()}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D8DCE3] bg-white px-2.5 text-xs font-medium text-[#111318] hover:bg-[#ECEFF3] dark:border-[#2C313B] dark:bg-[#161920] dark:text-white"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>{copiedLive ? 'Copied' : 'Copy map link'}</span>
              </button>
            </div>
          )}

          {liveGpsNote && (
            <p className="mt-2 text-xs font-medium text-[#E54823]">{liveGpsNote}</p>
          )}
        </div>

        {/* Local Emergency Audio Evidence Recorder */}
        <div className="rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Mic className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#111318] dark:text-white">
                  Emergency Audio Evidence
                </p>
              </div>
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                {recordingAudio
                  ? `Recording locally (${recordingSeconds}s / 15s)...`
                  : recorderSupported
                    ? 'Captures up to a 15-second voice note strictly on this device for emergency review.'
                    : 'Audio recording is unavailable in this browser.'}
              </p>
            </div>

            {recordingAudio ? (
              <button
                type="button"
                onClick={onStopAudioRecording}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#C63614] px-4 text-xs font-semibold text-white hover:bg-[#A62B0F] whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Stop &amp; Save</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!recorderSupported}
                onClick={onStartAudioRecording}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#111318] px-4 text-xs font-semibold text-white hover:bg-[#232833] disabled:opacity-40 whitespace-nowrap dark:bg-white dark:text-[#111318]"
              >
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Record 15s Clip</span>
              </button>
            )}
          </div>

          {audioNote && (
            <p className="mt-2 text-xs font-medium text-[#E54823]">{audioNote}</p>
          )}

          {evidenceClips.length > 0 && (
            <div className="mt-3 space-y-2 border-t border-[#E4E7EC] pt-3 dark:border-[#242934]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#111318] dark:text-white">
                  Saved clips ({evidenceClips.length})
                </span>
                <button
                  type="button"
                  onClick={onClearEvidenceClips}
                  className="text-[#6B7280] hover:text-[#E54823] dark:text-[#9CA3AF]"
                >
                  Clear all
                </button>
              </div>
              {evidenceClips.map((clip) => (
                <ClipPlayer key={clip.id} clip={clip} onDelete={onDeleteEvidenceClip} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
