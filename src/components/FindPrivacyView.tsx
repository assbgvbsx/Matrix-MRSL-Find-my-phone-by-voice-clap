import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  MapPin,
  MessageSquareText,
  Shield,
  Trash2,
} from 'lucide-react';
import { NativeGuardStatus } from '../lib/nativeBridge';
import { createPinVerifier, isSafeExternalUrl, verifyPin } from '../lib/security';
import {
  AudioEvidenceClip,
  DeviceIdentity,
  FindChecklistState,
  GeminiPresetSuggestion,
  GeminiRecoveryPlan,
  GpsSnapshot,
  IntruderSnapshot,
  PinVerifier,
  PingBackSettings,
  RecoveryCard,
} from '../types';
import { DeviceIdentityCard } from './DeviceIdentityCard';
import { EmergencyEvidenceCard } from './EmergencyEvidenceCard';
import { PermissionsCenterCard } from './PermissionsCenterCard';
import { PinPad } from './PinPad';
import { SecurityShieldPanel } from './SecurityShieldPanel';
import { ToggleSwitch } from './ToggleSwitch';
import { TrackerDetectorCard } from './TrackerDetectorCard';

const FIND_MY_DEVICE_URL = 'https://www.google.com/android/find/';

const PRESET_EXAMPLES = [
  'Noisy living room with TV on',
  'Quiet bedroom at night',
  'Kitchen while cooking',
];

const RECOVERY_EXAMPLES = [
  'Silent mode near the sofa, low battery',
  'Misplaced inside my backpack or car',
  'Left somewhere around the office',
];

interface FindPrivacyViewProps {
  settings: PingBackSettings;
  deviceIdentity: DeviceIdentity;
  recoveryCard: RecoveryCard;
  gpsSnapshot: GpsSnapshot | null;
  checklist: FindChecklistState;
  pinVerifier: PinVerifier | null;
  duressPinVerifier: PinVerifier | null;
  vaultUnlocked: boolean;
  motionSupported: boolean;
  motionCountdown: number;
  chargerSupported: boolean;
  isCharging: boolean | null;
  batteryPct: number | null;
  intruderSnapshots: IntruderSnapshot[];
  evidenceClips: AudioEvidenceClip[];
  liveTracking: boolean;
  livePointsCount: number;
  liveGpsNote: string | null;
  recordingAudio: boolean;
  recordingSeconds: number;
  audioNote: string | null;
  securityNote: string | null;
  nativeStatus: NativeGuardStatus | null;
  onRefreshNativeStatus: () => Promise<NativeGuardStatus | null>;
  onRequestBatteryExemption: () => void;
  onUnlockVault: () => void;
  onLockVault: () => void;
  onUpdateSettings: (patch: Partial<PingBackSettings>) => void;
  onUpdateDeviceIdentity: (identity: DeviceIdentity) => void;
  onToggleMotionAlarm: (enabled: boolean) => void;
  onToggleCollisionAlarm: (enabled: boolean) => void;
  onToggleLiveTracking: () => void;
  onStartAudioRecording: () => void;
  onStopAudioRecording: () => void;
  onDeleteEvidenceClip: (id: string) => void;
  onClearEvidenceClips: () => void;
  onTriggerSos: () => void;
  onTriggerTestBeacon?: () => void;
  onTestSelfie?: () => void;
  onEnterFakePowerOff: () => void;
  onEnterFakeAirplane: () => void;
  onDuressTriggered: (context: string) => void;
  onDeleteSnapshot: (id: string) => void;
  onClearSnapshots: () => void;
  onUpdateRecoveryCard: (card: RecoveryCard) => void;
  onSaveGpsSnapshot: (snapshot: GpsSnapshot) => void;
  onClearGpsSnapshot: () => void;
  onUpdateChecklist: (state: FindChecklistState) => void;
  onSetPinVerifier: (verifier: PinVerifier) => void;
  onRemovePinVerifier: () => void;
  onSetDuressPinVerifier: (verifier: PinVerifier) => void;
  onRemoveDuressPinVerifier: () => void;
  onApplyGeminiPreset: (preset: GeminiPresetSuggestion) => void;
  onWipeAllData: () => Promise<void>;
}

export const FindPrivacyView: React.FC<FindPrivacyViewProps> = ({
  settings,
  deviceIdentity,
  recoveryCard,
  gpsSnapshot,
  checklist,
  pinVerifier,
  duressPinVerifier,
  vaultUnlocked,
  motionSupported,
  motionCountdown,
  chargerSupported,
  isCharging,
  batteryPct,
  intruderSnapshots,
  evidenceClips,
  liveTracking,
  livePointsCount,
  liveGpsNote,
  recordingAudio,
  recordingSeconds,
  audioNote,
  securityNote,
  nativeStatus,
  onRefreshNativeStatus,
  onRequestBatteryExemption,
  onUnlockVault,
  onLockVault,
  onUpdateSettings,
  onUpdateDeviceIdentity,
  onToggleMotionAlarm,
  onToggleCollisionAlarm,
  onToggleLiveTracking,
  onStartAudioRecording,
  onStopAudioRecording,
  onDeleteEvidenceClip,
  onClearEvidenceClips,
  onTriggerSos,
  onTriggerTestBeacon,
  onTestSelfie,
  onEnterFakePowerOff,
  onEnterFakeAirplane,
  onDuressTriggered,
  onDeleteSnapshot,
  onClearSnapshots,
  onUpdateRecoveryCard,
  onSaveGpsSnapshot,
  onClearGpsSnapshot,
  onUpdateChecklist,
  onSetPinVerifier,
  onRemovePinVerifier,
  onSetDuressPinVerifier,
  onRemoveDuressPinVerifier,
  onApplyGeminiPreset,
  onWipeAllData,
}) => {
  // GPS capture state
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  // Recovery card save confirmation
  const [cardSavedToast, setCardSavedToast] = useState(false);

  // Gemini helper state
  const [helperMode, setHelperMode] = useState<'preset' | 'recovery'>('preset');
  const [envInput, setEnvInput] = useState('');
  const [situationInput, setSituationInput] = useState('');
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [presetResult, setPresetResult] = useState<GeminiPresetSuggestion | null>(null);
  const [presetApplied, setPresetApplied] = useState(false);
  const [recoveryResult, setRecoveryResult] = useState<GeminiRecoveryPlan | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // PIN & security state
  const [pinModal, setPinModal] = useState<
    'setup-first' | 'setup-confirm' | 'duress-first' | 'duress-confirm' | null
  >(null);
  const [pendingPin, setPendingPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wiping, setWiping] = useState(false);

  const securityLocked = Boolean(pinVerifier && settings.requirePinForSecurity && !vaultUnlocked);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const captureLocalGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Location is not supported in this browser.');
      return;
    }
    setGpsLoading(true);
    setGpsStatus('Getting your local coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const snapshot: GpsSnapshot = {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy || 0),
          capturedAt: Date.now(),
        };
        onSaveGpsSnapshot(snapshot);
        setGpsLoading(false);
        setGpsStatus('Saved strictly on this device.');
        window.setTimeout(() => setGpsStatus(null), 3500);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('Location permission denied. Nothing was saved.');
        } else {
          setGpsStatus('Could not read GPS right now. Try again near a window.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleGeneratePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (settings.strictOfflineMode) return;
    const text = envInput.trim();
    if (text.length < 4) {
      setGeminiError('Write a brief description of your room or noise level.');
      return;
    }
    setGeminiLoading(true);
    setGeminiError(null);
    setPresetApplied(false);
    try {
      const response = await fetch('/api/gemini/preset-tuner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ environmentText: text }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setGeminiError('Smart Helper needs a connected server. All offline PingBack controls work right here on your phone.');
        return;
      }
      const data = (await response.json()) as { preset?: GeminiPresetSuggestion; error?: string };
      if (!response.ok || !data.preset) {
        setGeminiError(data.error || 'Could not generate a preset right now.');
        return;
      }
      setPresetResult(data.preset);
    } catch {
      setGeminiError('Network unavailable. Your offline controls still work normally.');
    } finally {
      setGeminiLoading(false);
    }
  };

  const handleGenerateRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (settings.strictOfflineMode) return;
    const text = situationInput.trim();
    if (text.length < 4) {
      setGeminiError('Write a brief note about where your phone went missing.');
      return;
    }
    setGeminiLoading(true);
    setGeminiError(null);
    try {
      const response = await fetch('/api/gemini/recovery-helper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ situationText: text }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setGeminiError('Smart Helper needs a connected server. Use the Find My Device checklist above offline.');
        return;
      }
      const data = (await response.json()) as { plan?: GeminiRecoveryPlan; error?: string };
      if (!response.ok || !data.plan) {
        setGeminiError(data.error || 'Could not generate a recovery plan right now.');
        return;
      }
      setRecoveryResult(data.plan);
    } catch {
      setGeminiError('Network unavailable. Use the Find My Device checklist above offline.');
    } finally {
      setGeminiLoading(false);
    }
  };

  const handleFirstPin = (pin: string) => {
    setPendingPin(pin);
    setPinError(null);
    setPinModal('setup-confirm');
  };

  const handleConfirmPin = async (pin: string) => {
    if (pin !== pendingPin) {
      setPinError('PINs did not match. Try again.');
      setPinModal('setup-first');
      setPendingPin('');
      return;
    }
    const verifier = await createPinVerifier(pin);
    onSetPinVerifier(verifier);
    setPendingPin('');
    setPinError(null);
    setPinModal(null);
  };

  const handleFirstDuressPin = async (pin: string) => {
    if (pinVerifier && (await verifyPin(pin, pinVerifier))) {
      setPinError('Choose a different PIN from your main PIN.');
      return;
    }
    setPendingPin(pin);
    setPinError(null);
    setPinModal('duress-confirm');
  };

  const handleConfirmDuressPin = async (pin: string) => {
    if (pin !== pendingPin) {
      setPinError('PINs did not match. Try again.');
      setPinModal('duress-first');
      setPendingPin('');
      return;
    }
    const verifier = await createPinVerifier(pin);
    onSetDuressPinVerifier(verifier);
    setPendingPin('');
    setPinError(null);
    setPinModal(null);
  };

  const handleUnlockAttempt = async (pin: string) => {
    if (!pinVerifier) return;
    const ok = await verifyPin(pin, pinVerifier);
    if (ok) {
      setUnlockError(null);
      onUnlockVault();
      return;
    }
    if (duressPinVerifier && (await verifyPin(pin, duressPinVerifier))) {
      setUnlockError(null);
      onDuressTriggered('Duress PIN entered on Security Vault');
      onUnlockVault();
      return;
    }
    setUnlockError('Incorrect PIN. Please try again.');
  };

  const handleConfirmWipe = async () => {
    setWiping(true);
    try {
      await onWipeAllData();
      setPresetResult(null);
      setRecoveryResult(null);
      setConfirmWipe(false);
    } finally {
      setWiping(false);
    }
  };

  const checklistCompleted = Object.values(checklist).filter(Boolean).length;
  const mapsUrl = gpsSnapshot
    ? `https://maps.google.com/?q=${gpsSnapshot.latitude},${gpsSnapshot.longitude}`
    : '';

  return (
    <div className="space-y-6">
      <SecurityShieldPanel
        settings={settings}
        deviceIdentity={deviceIdentity}
        motionSupported={motionSupported}
        motionCountdown={motionCountdown}
        chargerSupported={chargerSupported}
        isCharging={isCharging}
        batteryPct={batteryPct}
        gpsSnapshot={gpsSnapshot}
        intruderSnapshots={intruderSnapshots}
        securityNote={securityNote}
        hasPinLock={Boolean(pinVerifier)}
        hasDuressPin={Boolean(duressPinVerifier)}
        onUpdateSettings={onUpdateSettings}
        onToggleMotionAlarm={onToggleMotionAlarm}
        onToggleCollisionAlarm={onToggleCollisionAlarm}
        onTriggerSos={onTriggerSos}
        onTestSelfie={onTestSelfie}
        onEnterFakePowerOff={onEnterFakePowerOff}
        onEnterFakeAirplane={onEnterFakeAirplane}
        onDeleteSnapshot={onDeleteSnapshot}
        onClearSnapshots={onClearSnapshots}
      />

      <PermissionsCenterCard
        nativeStatus={nativeStatus}
        onRefreshNativeStatus={onRefreshNativeStatus}
        onRequestBatteryExemption={onRequestBatteryExemption}
      />

      <EmergencyEvidenceCard
        settings={settings}
        deviceIdentity={deviceIdentity}
        gpsSnapshot={gpsSnapshot}
        pinVerifier={pinVerifier}
        duressPinVerifier={duressPinVerifier}
        liveTracking={liveTracking}
        livePointsCount={livePointsCount}
        liveGpsNote={liveGpsNote}
        evidenceClips={evidenceClips}
        recordingAudio={recordingAudio}
        recordingSeconds={recordingSeconds}
        audioNote={audioNote}
        onToggleLiveTracking={onToggleLiveTracking}
        onStartAudioRecording={onStartAudioRecording}
        onStopAudioRecording={onStopAudioRecording}
        onDeleteEvidenceClip={onDeleteEvidenceClip}
        onClearEvidenceClips={onClearEvidenceClips}
      />

      <DeviceIdentityCard
        identity={deviceIdentity}
        gpsSnapshot={gpsSnapshot}
        recoveryCard={recoveryCard}
        onUpdateIdentity={onUpdateDeviceIdentity}
      />

      <TrackerDetectorCard
        deviceIdentity={deviceIdentity}
        gpsSnapshot={gpsSnapshot}
        recoveryCard={recoveryCard}
        onTriggerTestBeacon={onTriggerTestBeacon ?? onTriggerSos}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Google Find My Device + Local Recovery Card */}
        <div className="space-y-6 lg:col-span-6">
          <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                  <MapPin className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                  <span>Google Find My Device</span>
                </div>
                <h2 className="font-display mt-1.5 text-xl font-semibold text-[#111318] dark:text-white">
                  Find Hub & Local GPS
                </h2>
              </div>
              {isSafeExternalUrl(FIND_MY_DEVICE_URL) && (
                <a
                  href={FIND_MY_DEVICE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#111318] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#232833] whitespace-nowrap dark:bg-white dark:text-[#111318] dark:hover:bg-[#E5E7EB]"
                >
                  <span>Open Find Hub</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            <p className="mt-2 text-sm text-[#5A6270] dark:text-[#9CA3AF]">
              Use Google&apos;s official portal to ring, lock, or locate your phone from another device. Web apps cannot control system Find My Device remotely.
            </p>

            {/* Local-only last-known GPS snapshot */}
            <div className="mt-5 rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[#111318] dark:text-white">
                  On-device last-known GPS
                </p>
                <button
                  type="button"
                  disabled={gpsLoading}
                  onClick={captureLocalGps}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] bg-white px-3 text-xs font-medium text-[#111318] transition-colors hover:bg-[#ECEFF3] disabled:opacity-50 whitespace-nowrap dark:border-[#2C313B] dark:bg-[#1C2029] dark:text-white"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#E54823]" aria-hidden="true" />
                  <span>{gpsLoading ? 'Saving...' : gpsSnapshot ? 'Update locally' : 'Save location'}</span>
                </button>
              </div>

              {gpsSnapshot ? (
                <div className="mt-3 space-y-2.5">
                  <p className="font-mono text-sm tabular-nums text-[#111318] dark:text-white">
                    {gpsSnapshot.latitude.toFixed(6)}, {gpsSnapshot.longitude.toFixed(6)}
                  </p>
                  <p className="font-mono text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                    ±{gpsSnapshot.accuracyMeters}m · Saved{' '}
                    {new Date(gpsSnapshot.capturedAt).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {' '}· Never uploaded
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          'gps',
                          `${gpsSnapshot.latitude.toFixed(6)}, ${gpsSnapshot.longitude.toFixed(6)}`
                        )
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] bg-white px-3 text-xs font-medium text-[#111318] hover:bg-[#ECEFF3] dark:border-[#2C313B] dark:bg-[#1C2029] dark:text-white"
                    >
                      {copiedKey === 'gps' ? (
                        <Check className="h-3.5 w-3.5 text-[#E54823]" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedKey === 'gps' ? 'Copied' : 'Copy'}</span>
                    </button>
                    {mapsUrl && isSafeExternalUrl(mapsUrl) && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] bg-white px-3 text-xs font-medium text-[#111318] hover:bg-[#ECEFF3] dark:border-[#2C313B] dark:bg-[#1C2029] dark:text-white"
                      >
                        <span>View map</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={onClearGpsSnapshot}
                      className="inline-flex min-h-[36px] items-center gap-1 px-2.5 text-xs font-medium text-[#6B7280] hover:text-[#E54823] dark:text-[#9CA3AF]"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Optional snapshot stored only in your browser. PingBack never transmits GPS coordinates to any server.
                </p>
              )}

              {gpsStatus && (
                <p className="mt-2 text-xs font-medium text-[#E54823]">{gpsStatus}</p>
              )}
            </div>

            {/* Readiness checklist */}
            <div className="mt-5 border-t border-[#ECEEF2] pt-5 dark:border-[#242934]">
              <div className="flex items-baseline justify-between">
                <p className="text-sm font-medium text-[#111318] dark:text-white">
                  Device readiness checklist
                </p>
                <span className="font-mono text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                  {checklistCompleted}/6 ready
                </span>
              </div>
              <div className="mt-3 divide-y divide-[#ECEEF2] dark:divide-[#242934]">
                {[
                  { key: 'locationEnabled', label: 'Location service turned on in phone settings' },
                  { key: 'findMyDeviceOn', label: 'Google Find My Device enabled on your account' },
                  { key: 'offlineFindingOn', label: 'Find your offline devices enabled (Android)' },
                  { key: 'lockScreenInfoSet', label: 'Backup contact info added to phone lock screen' },
                  { key: 'otpHiddenOnLock', label: 'Hide sensitive OTP notifications on lock screen' },
                  { key: 'simPinEnabled', label: 'SIM card lock PIN enabled in Android Security' },
                ].map((item) => {
                  const checked = checklist[item.key as keyof FindChecklistState];
                  return (
                    <label
                      key={item.key}
                      className="flex min-h-[44px] cursor-pointer items-center gap-3 py-2 text-sm text-[#374151] dark:text-[#CBD5E1]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          onUpdateChecklist({
                            ...checklist,
                            [item.key]: e.target.checked,
                          })
                        }
                        className="h-4 w-4 shrink-0 rounded border-[#C8CDD6] accent-[#E54823]"
                      />
                      <span>{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Local Recovery Card */}
          <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#111318] dark:text-white">
                  Lost-Phone Recovery Card
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Stored locally only. Shown on your alert screen if someone finds your ringing phone.
                </p>
              </div>
              <ToggleSwitch
                checked={recoveryCard.showOnAlert}
                onChange={(val) => onUpdateRecoveryCard({ ...recoveryCard, showOnAlert: val })}
                label="Show recovery card on alert screen"
              />
            </div>

            <div className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="rec-owner"
                    className="block text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]"
                  >
                    Owner name (optional)
                  </label>
                  <input
                    id="rec-owner"
                    type="text"
                    maxLength={60}
                    value={recoveryCard.ownerName}
                    onChange={(e) =>
                      onUpdateRecoveryCard({ ...recoveryCard, ownerName: e.target.value })
                    }
                    placeholder="e.g. Alex"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 text-sm text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rec-contact"
                    className="block text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]"
                  >
                    Backup phone or email
                  </label>
                  <input
                    id="rec-contact"
                    type="text"
                    maxLength={80}
                    value={recoveryCard.backupContact}
                    onChange={(e) =>
                      onUpdateRecoveryCard({ ...recoveryCard, backupContact: e.target.value })
                    }
                    placeholder="Family number or email"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 text-sm text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="rec-msg"
                  className="block text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]"
                >
                  Return message
                </label>
                <textarea
                  id="rec-msg"
                  rows={2}
                  maxLength={180}
                  value={recoveryCard.returnMessage}
                  onChange={(e) =>
                    onUpdateRecoveryCard({ ...recoveryCard, returnMessage: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 py-2.5 text-sm text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  {cardSavedToast ? 'Saved to this device.' : 'Changes auto-save locally.'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateRecoveryCard(recoveryCard);
                    setCardSavedToast(true);
                    window.setTimeout(() => setCardSavedToast(false), 2000);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] px-3 text-xs font-medium text-[#111318] hover:bg-[#F5F6F8] dark:border-[#2C313B] dark:text-white dark:hover:bg-[#232833]"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save card</span>
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Privacy & Security Vault + Opt-In Text-Only Gemini Helper */}
        <div className="space-y-6 lg:col-span-6">
          {/* Privacy & Security Vault */}
          <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                  <Shield className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                  <span>On-device security</span>
                </div>
                <h2 className="font-display mt-1.5 text-xl font-semibold text-[#111318] dark:text-white">
                  Privacy & App Lock
                </h2>
              </div>
              {pinVerifier && vaultUnlocked && settings.requirePinForSecurity && (
                <button
                  type="button"
                  onClick={onLockVault}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] px-3 text-xs font-medium text-[#111318] hover:bg-[#F5F6F8] whitespace-nowrap dark:border-[#2C313B] dark:text-white"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lock now</span>
                </button>
              )}
            </div>

            {securityLocked ? (
              <div className="mt-6 rounded-2xl bg-[#F5F6F8] p-6 dark:bg-[#0D0F13]">
                <PinPad
                  title="Security controls locked"
                  subtitle="Enter your local PIN to manage privacy mode, PIN lock, or data wipe."
                  submitLabel="Unlock"
                  error={unlockError}
                  onSubmit={handleUnlockAttempt}
                />
              </div>
            ) : (
              <>
                <div className="mt-4 divide-y divide-[#ECEEF2] dark:divide-[#242934]">
                  {/* Strict Offline Mode */}
                  <div className="flex items-center justify-between gap-4 py-3.5">
                    <div>
                      <p className="text-sm font-medium text-[#111318] dark:text-white">
                        Strict offline privacy mode
                      </p>
                      <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                        Pauses browser voice recognition and blocks optional Gemini calls so nothing leaves your phone.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={settings.strictOfflineMode}
                      onChange={(val) =>
                        onUpdateSettings({
                          strictOfflineMode: val,
                          ...(val ? { voiceEnabled: false } : {}),
                        })
                      }
                      label="Toggle strict offline privacy mode"
                    />
                  </div>

                  {/* PIN Lock Setup */}
                  <div className="py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-[#111318] dark:text-white">
                          Local PIN lock
                        </p>
                        <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                          {pinVerifier
                            ? `${pinVerifier.length}-digit salted hash saved on this device`
                            : 'Protect security controls or require a PIN to stop an active alert.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingPin('');
                            setPinError(null);
                            setPinModal('setup-first');
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] bg-[#F8F9FB] px-3 text-xs font-medium text-[#111318] hover:bg-[#ECEFF3] whitespace-nowrap dark:border-[#2C313B] dark:bg-[#1E222C] dark:text-white"
                        >
                          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{pinVerifier ? 'Change PIN' : 'Set PIN'}</span>
                        </button>
                        {pinVerifier && (
                          <button
                            type="button"
                            onClick={onRemovePinVerifier}
                            className="min-h-[40px] rounded-lg px-2.5 text-xs font-medium text-[#6B7280] hover:text-[#E54823] dark:text-[#9CA3AF]"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    {pinVerifier && (
                      <div className="mt-3 space-y-2 rounded-xl bg-[#F5F6F8] px-4 py-2.5 dark:bg-[#0D0F13]">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs text-[#374151] dark:text-[#CBD5E1]">
                            Require PIN to silence ringing alert
                          </span>
                          <ToggleSwitch
                            checked={settings.requirePinToStopAlert}
                            onChange={(val) => onUpdateSettings({ requirePinToStopAlert: val })}
                            label="Require PIN to silence alert"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs text-[#374151] dark:text-[#CBD5E1]">
                            Require PIN to open this security vault
                          </span>
                          <ToggleSwitch
                            checked={settings.requirePinForSecurity}
                            onChange={(val) => onUpdateSettings({ requirePinForSecurity: val })}
                            label="Require PIN for security vault"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Duress / Emergency Silent PIN */}
                  <div className="py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#111318] dark:text-white">
                          Emergency Duress PIN
                        </p>
                        <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                          {duressPinVerifier
                            ? `${duressPinVerifier.length}-digit silent PIN active · saves local selfie & GPS quietly`
                            : 'Optional second PIN that appears to unlock while silently logging GPS & intruder photo.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingPin('');
                            setPinError(null);
                            setPinModal('duress-first');
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] bg-[#F8F9FB] px-3 text-xs font-medium text-[#111318] hover:bg-[#ECEFF3] whitespace-nowrap dark:border-[#2C313B] dark:bg-[#1E222C] dark:text-white"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-[#E54823]" aria-hidden="true" />
                          <span>{duressPinVerifier ? 'Change' : 'Set Duress PIN'}</span>
                        </button>
                        {duressPinVerifier && (
                          <button
                            type="button"
                            onClick={onRemoveDuressPinVerifier}
                            className="min-h-[40px] rounded-lg px-2.5 text-xs font-medium text-[#6B7280] hover:text-[#E54823] dark:text-[#9CA3AF]"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Plain data boundary summary */}
                  <div className="py-3.5 text-xs text-[#5A6270] dark:text-[#9CA3AF]">
                    <p className="font-medium text-[#111318] dark:text-white">
                      Your data boundary
                    </p>
                    <p className="mt-1 leading-relaxed">
                      Clap audio: on-device only · Ringtone, GPS &amp; PIN hash: local storage only · Gemini helper: opt-in text only (zero server retention)
                    </p>
                  </div>

                  {/* One-tap Wipe All Local Data */}
                  <div className="pt-4">
                    {!confirmWipe ? (
                      <button
                        type="button"
                        onClick={() => setConfirmWipe(true)}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#F2C3B8] bg-[#FFF4F1] px-4 text-sm font-medium text-[#9C2A10] transition-colors hover:bg-[#FEE8E3] dark:border-[#6A2B1F] dark:bg-[#2A1410] dark:text-[#FCA997]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>Wipe All Local Data</span>
                      </button>
                    ) : (
                      <div className="rounded-2xl border border-[#F2C3B8] bg-[#FFF4F1] p-4 dark:border-[#6A2B1F] dark:bg-[#2A1410]">
                        <p className="text-sm font-medium text-[#9C2A10] dark:text-[#FCA997]">
                          Delete all saved PingBack data from this device?
                        </p>
                        <p className="mt-1 text-xs text-[#7C2D12] dark:text-[#FDBA74]">
                          Clears settings, trigger history, custom ringtone, recovery card, GPS snapshot, checklist, and PIN lock.
                        </p>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            disabled={wiping}
                            onClick={() => void handleConfirmWipe()}
                            className="min-h-[42px] flex-1 rounded-xl bg-[#C63614] px-4 text-xs font-semibold text-white hover:bg-[#A62B0F] disabled:opacity-50"
                          >
                            {wiping ? 'Wiping...' : 'Confirm wipe'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmWipe(false)}
                            className="min-h-[42px] flex-1 rounded-xl border border-[#D8DCE3] bg-white px-4 text-xs font-medium text-[#111318] dark:border-[#2C313B] dark:bg-[#1C2029] dark:text-white"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Opt-in Text-Only Google Gemini Helper */}
          <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                  <MessageSquareText className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                  <span>Google Gemini · Text only</span>
                </div>
                <h2 className="font-display mt-1.5 text-xl font-semibold text-[#111318] dark:text-white">
                  Smart Helper
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F2F4F7] p-1 dark:bg-[#0D0F13]">
                <button
                  type="button"
                  onClick={() => {
                    setHelperMode('preset');
                    setGeminiError(null);
                  }}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    helperMode === 'preset'
                      ? 'bg-white text-[#111318] shadow-sm dark:bg-[#232833] dark:text-white'
                      : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF]'
                  }`}
                >
                  Preset Tuner
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHelperMode('recovery');
                    setGeminiError(null);
                  }}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    helperMode === 'recovery'
                      ? 'bg-white text-[#111318] shadow-sm dark:bg-[#232833] dark:text-white'
                      : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF]'
                  }`}
                >
                  Recovery Plan
                </button>
              </div>
            </div>

            {settings.strictOfflineMode ? (
              <div className="mt-5 rounded-2xl bg-[#F5F6F8] p-5 text-sm text-[#4B5362] dark:bg-[#0D0F13] dark:text-[#CBD5E1]">
                <p className="font-medium text-[#111318] dark:text-white">
                  Paused in Strict Offline Mode
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                  Zero external requests are allowed right now. Switch off Strict Offline Privacy Mode above if you want to send a short text description to Gemini (never audio or GPS).
                </p>
              </div>
            ) : helperMode === 'preset' ? (
              <form onSubmit={(e) => void handleGeneratePreset(e)} className="mt-4 space-y-3">
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Describe your room noise in plain text. Only the text below is sent with zero server retention—no audio or location leaves your phone.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setEnvInput(ex)}
                      className="rounded-lg bg-[#F2F4F7] px-2.5 py-1.5 text-xs text-[#374151] transition-colors hover:bg-[#E5E8EE] dark:bg-[#232833] dark:text-[#D1D5DB] dark:hover:bg-[#2E3442]"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={envInput}
                  onChange={(e) => setEnvInput(e.target.value)}
                  placeholder="Describe where you leave your phone (e.g. noisy kitchen while cooking)..."
                  className="w-full rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 py-2.5 text-sm text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                    {envInput.length}/400
                  </span>
                  <button
                    type="submit"
                    disabled={geminiLoading}
                    className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#111318] px-4 text-sm font-medium text-white transition-colors hover:bg-[#232833] disabled:opacity-50 dark:bg-white dark:text-[#111318]"
                  >
                    {geminiLoading ? 'Tuning...' : 'Suggest Preset'}
                  </button>
                </div>

                {geminiError && (
                  <p role="alert" className="text-xs font-medium text-[#C63614] dark:text-[#FCA997]">
                    {geminiError}
                  </p>
                )}

                {presetResult && (
                  <div className="mt-4 rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
                    <p className="font-display text-base font-semibold text-[#111318] dark:text-white">
                      {presetResult.presetName}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#4B5362] dark:text-[#CBD5E1]">
                      {presetResult.rationale}
                    </p>
                    <p className="mt-2.5 font-mono text-xs tabular-nums text-[#5A6270] dark:text-[#9CA3AF]">
                      {presetResult.clapCount} {presetResult.clapCount === 1 ? 'clap' : 'claps'} · Sens {presetResult.clapSensitivity}% · Vol {presetResult.volume}% · {presetResult.tonePreset} · {presetResult.flashCadence}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyGeminiPreset(presetResult);
                        setPresetApplied(true);
                      }}
                      className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#E54823] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#CC3D1C]"
                    >
                      {presetApplied ? (
                        <>
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>Applied to PingBack</span>
                        </>
                      ) : (
                        <span>Apply Preset Locally</span>
                      )}
                    </button>
                  </div>
                )}
              </form>
            ) : (
              <form onSubmit={(e) => void handleGenerateRecovery(e)} className="mt-4 space-y-3">
                <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Describe how your phone went missing (avoid personal numbers or addresses). Only this text is sent with zero retention.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {RECOVERY_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setSituationInput(ex)}
                      className="rounded-lg bg-[#F2F4F7] px-2.5 py-1.5 text-xs text-[#374151] transition-colors hover:bg-[#E5E8EE] dark:bg-[#232833] dark:text-[#D1D5DB] dark:hover:bg-[#2E3442]"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={situationInput}
                  onChange={(e) => setSituationInput(e.target.value)}
                  placeholder="Describe the situation (e.g. silent mode near couch, 15% battery)..."
                  className="w-full rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 py-2.5 text-sm text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                    {situationInput.length}/400
                  </span>
                  <button
                    type="submit"
                    disabled={geminiLoading}
                    className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#111318] px-4 text-sm font-medium text-white transition-colors hover:bg-[#232833] disabled:opacity-50 dark:bg-white dark:text-[#111318]"
                  >
                    {geminiLoading ? 'Planning...' : 'Get Recovery Plan'}
                  </button>
                </div>

                {geminiError && (
                  <p role="alert" className="text-xs font-medium text-[#C63614] dark:text-[#FCA997]">
                    {geminiError}
                  </p>
                )}

                {recoveryResult && (
                  <div className="mt-4 space-y-3 rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
                    <p className="text-sm font-medium text-[#111318] dark:text-white">
                      {recoveryResult.summary}
                    </p>
                    <ol className="space-y-2 text-xs leading-relaxed text-[#374151] dark:text-[#CBD5E1]">
                      {recoveryResult.steps.map((step, i) => (
                        <li key={i}>
                          {i + 1}. {step}
                        </li>
                      ))}
                    </ol>
                    <div className="border-t border-[#E4E7EC] pt-3 dark:border-[#242934]">
                      <p className="text-[11px] font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                        Suggested lock-screen message
                      </p>
                      <p className="mt-1 text-xs text-[#111318] dark:text-white">
                        {recoveryResult.lockScreenMessage}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRecoveryCard({
                              ...recoveryCard,
                              returnMessage: recoveryResult.lockScreenMessage,
                            })
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#E54823] px-3.5 text-xs font-semibold text-white hover:bg-[#CC3D1C]"
                        >
                          Use on Recovery Card
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void copyText(
                              'steps',
                              recoveryResult.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')
                            )
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] bg-white px-3 text-xs font-medium text-[#111318] dark:border-[#2C313B] dark:bg-[#1C2029] dark:text-white"
                        >
                          {copiedKey === 'steps' ? 'Copied' : 'Copy steps'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </form>
            )}
          </section>
        </div>
      </div>

      {/* PIN Setup Modal */}
      {pinModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-[#161920]">
            <PinPad
              key={pinModal}
              title={
                pinModal === 'setup-first'
                  ? 'Choose a 4–6 digit PIN'
                  : pinModal === 'setup-confirm'
                    ? 'Confirm your PIN'
                    : pinModal === 'duress-first'
                      ? 'Choose a Duress PIN'
                      : 'Confirm Duress PIN'
              }
              subtitle={
                pinModal === 'setup-first'
                  ? 'Hashed locally with Web Crypto. Never uploaded.'
                  : pinModal === 'duress-first'
                    ? 'Must differ from your main PIN. Unlocks silently while capturing local GPS & selfie.'
                    : 'Re-enter the same PIN to save it.'
              }
              submitLabel={
                pinModal === 'setup-first' || pinModal === 'duress-first' ? 'Next' : 'Save PIN'
              }
              error={pinError}
              onSubmit={
                pinModal === 'setup-first'
                  ? handleFirstPin
                  : pinModal === 'setup-confirm'
                    ? handleConfirmPin
                    : pinModal === 'duress-first'
                      ? (pin) => void handleFirstDuressPin(pin)
                      : (pin) => void handleConfirmDuressPin(pin)
              }
              onCancel={() => {
                setPinModal(null);
                setPendingPin('');
                setPinError(null);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
