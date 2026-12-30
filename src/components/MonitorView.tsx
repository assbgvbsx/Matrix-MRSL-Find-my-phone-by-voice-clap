import React from 'react';
import {
  BatteryCharging,
  BellRing,
  ChevronRight,
  Flashlight,
  Hand,
  Mic,
  MicOff,
  ShieldCheck,
  Smartphone,
  Volume2,
} from 'lucide-react';
import { AcousticMetrics } from '../lib/clapDetector';
import { NativeGuardStatus } from '../lib/nativeBridge';
import {
  NavTab,
  PingBackSettings,
  TONE_PRESETS,
  VIBRATION_PRESETS,
} from '../types';
import { AcousticMeter } from './AcousticMeter';
import { ToggleSwitch } from './ToggleSwitch';

interface MonitorViewProps {
  settings: PingBackSettings;
  isArmed: boolean;
  micError: string | null;
  voiceStatus: 'listening' | 'paused' | 'unsupported' | 'error' | 'idle';
  voiceNote: string | null;
  transcript: string;
  metrics: AcousticMetrics | null;
  clapTickCount: number;
  wakeLockActive: boolean;
  nativeStatus: NativeGuardStatus | null;
  nativeBusy: boolean;
  nativeFeedback: string | null;
  onToggleArm: () => void;
  onTestAlert: () => void;
  onToggleNativeGuard: () => void;
  onRequestBatteryExemption: () => void;
  onTestNativeRingtone: () => void;
  onStopNativeAlert: () => void;
  onUpdateSettings: (patch: Partial<PingBackSettings>) => void;
  onRequestVoiceEnable: (phraseIds?: string[]) => void;
  onToggleBuiltInPhrase: (phraseId: string, enabled: boolean) => void;
  onNavigate: (tab: NavTab) => void;
}

export const MonitorView: React.FC<MonitorViewProps> = ({
  settings,
  isArmed,
  micError,
  voiceStatus,
  voiceNote,
  transcript,
  metrics,
  clapTickCount,
  wakeLockActive,
  nativeStatus,
  nativeBusy,
  nativeFeedback,
  onToggleArm,
  onTestAlert,
  onToggleNativeGuard,
  onRequestBatteryExemption,
  onTestNativeRingtone,
  onStopNativeAlert,
  onUpdateSettings,
  onRequestVoiceEnable,
  onToggleBuiltInPhrase,
  onNavigate,
}) => {
  const toneLabel =
    settings.tonePreset === 'custom' && settings.customToneName
      ? settings.customToneName
      : TONE_PRESETS.find((t) => t.id === settings.tonePreset)?.name ?? 'Classic Phone Ring';

  const vibLabel =
    VIBRATION_PRESETS.find((v) => v.id === settings.vibrationPattern)?.name ?? 'Strong Pulse';

  const okGoogleEnabled = settings.voicePhrases.find((p) => p.id === 'ok-google')?.enabled ?? false;
  const phoneOrMobileEnabled =
    (settings.voicePhrases.find((p) => p.id === 'phone')?.enabled ?? false) ||
    (settings.voicePhrases.find((p) => p.id === 'mobile')?.enabled ?? false);

  const flashLabel = settings.cameraTorchEnabled && settings.screenFlashEnabled
    ? 'LED torch & screen strobe'
    : settings.cameraTorchEnabled
      ? 'Rear camera LED torch'
      : settings.screenFlashEnabled
        ? 'Screen strobe only'
        : 'Off';

  const dbDisplay = isArmed && metrics ? `${Math.round(metrics.db)} dB` : '-- dB';
  const peakDisplay = isArmed && metrics ? `${Math.round(metrics.peak * 100)}%` : '0%';

  return (
    <div className="space-y-6">
      {micError && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F2C3B8] bg-[#FFF4F1] px-5 py-3.5 text-sm text-[#9C2A10] dark:border-[#6A2B1F] dark:bg-[#2A1410] dark:text-[#FCA997]"
        >
          {micError}
        </div>
      )}

      {(settings.motionAlarmEnabled ||
        settings.collisionAlarmEnabled ||
        settings.chargerAlarmEnabled ||
        nativeStatus?.serviceRunning) && (
        <button
          type="button"
          onClick={() => onNavigate('find')}
          className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-2xl border border-[#E4E7EC] bg-white px-5 py-2.5 text-left text-xs text-[#374151] transition-colors hover:border-[#C8CDD6] dark:border-[#262B36] dark:bg-[#161920] dark:text-[#D1D5DB] dark:hover:border-[#3A4150]"
        >
          <span className="min-w-0 truncate">
            <strong className="font-semibold text-[#111318] dark:text-white">Active guards:</strong>{' '}
            {[
              nativeStatus?.serviceRunning ? 'Screen-off clap' : null,
              settings.motionAlarmEnabled ? 'Motion alarm' : null,
              settings.collisionAlarmEnabled ? 'Collision SOS' : null,
              settings.chargerAlarmEnabled ? 'Charger unplug' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-[#E54823] whitespace-nowrap">
            Manage
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </button>
      )}

      {/* Primary 2-column command surface */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Left: Focal Arm / Disarm Control */}
        <section className="flex flex-col items-center justify-between rounded-3xl border border-[#E4E7EC] bg-white p-8 text-center dark:border-[#262B36] dark:bg-[#161920] lg:col-span-5">
          <div className="w-full">
            <h1
              className="font-display text-2xl font-semibold tracking-tight text-[#111318] dark:text-white sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              {isArmed ? 'Listening for your signal' : 'Find your phone fast'}
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-sm text-[#5A6270] dark:text-[#9CA3AF]">
              {isArmed
                ? 'Clap or call out a wake phrase to ring, vibrate, and flash.'
                : 'Turn on the listener to respond to claps, OK Google, phone, or mobile.'}
            </p>
          </div>

          <div className="relative my-9 flex items-center justify-center">
            {isArmed && (
              <>
                <span
                  aria-hidden="true"
                  className="animate-sonar pointer-events-none absolute h-40 w-40 rounded-full border border-[#E54823]/40"
                />
                <span
                  aria-hidden="true"
                  className="animate-sonar-delayed pointer-events-none absolute h-40 w-40 rounded-full border border-[#E54823]/30"
                />
              </>
            )}

            <button
              type="button"
              onClick={onToggleArm}
              aria-pressed={isArmed}
              className={`relative z-10 flex h-40 w-40 flex-col items-center justify-center rounded-full transition-all duration-200 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#E54823]/40 ${
                isArmed
                  ? 'bg-[#E54823] text-white shadow-lg shadow-[#E54823]/25 hover:bg-[#CC3D1C]'
                  : 'bg-[#111318] text-white shadow-md hover:bg-[#232833] dark:bg-white dark:text-[#111318] dark:hover:bg-[#E5E7EB]'
              }`}
            >
              {isArmed ? (
                <Mic className="h-9 w-9" aria-hidden="true" />
              ) : (
                <MicOff className="h-9 w-9" aria-hidden="true" />
              )}
              <span className="font-display mt-2.5 text-sm font-semibold tracking-tight">
                {isArmed ? 'Stop Listening' : 'Start Listening'}
              </span>
            </button>
          </div>

          <div className="flex w-full flex-col gap-3">
            <button
              type="button"
              onClick={onTestAlert}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-4 py-3 text-sm font-medium text-[#111318] transition-colors hover:bg-[#ECEFF3] dark:border-[#2C313B] dark:bg-[#1E222C] dark:text-[#F3F4F6] dark:hover:bg-[#262B37]"
            >
              <BellRing className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <span>Test Ring, Vibrate & Flash</span>
            </button>

            <div className="flex items-center justify-center gap-2 pt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              <span>{isArmed ? 'Guard active' : 'Guard paused'}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onUpdateSettings({ keepAwake: !settings.keepAwake })}
                className="underline decoration-[#D0D5DD] underline-offset-2 transition-colors hover:text-[#111318] dark:decoration-[#3A4150] dark:hover:text-white"
              >
                {wakeLockActive
                  ? 'Screen staying awake'
                  : settings.keepAwake
                    ? 'Keep awake: On'
                    : 'Keep awake: Off'}
              </button>
            </div>
          </div>
        </section>

        {/* Right: Live Acoustic Meter & Trigger Controls */}
        <section className="flex flex-col justify-between rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#111318] dark:text-white">
                Acoustic Monitor
              </h2>
              <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-[#5A6270] dark:text-[#9CA3AF]">
                <span>{dbDisplay}</span>
                <span aria-hidden="true">·</span>
                <span>Peak {peakDisplay}</span>
                {isArmed && settings.clapEnabled && clapTickCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#E54823]">
                      Clap {clapTickCount}/{settings.clapCount}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-2xl bg-[#F5F6F8] p-3 dark:bg-[#0D0F13]">
              <AcousticMeter
                isArmed={isArmed}
                metrics={metrics}
                sensitivity={settings.clapSensitivity}
                darkMode={settings.theme === 'dark'}
                height={148}
              />
            </div>

            {/* Live transcript readout */}
            <div className="mt-4 flex min-h-[48px] items-center justify-between gap-4 border-b border-[#ECEEF2] pb-4 dark:border-[#242934]">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                  {isArmed
                    ? voiceStatus === 'listening'
                      ? 'Last heard speech'
                      : voiceStatus === 'unsupported'
                        ? 'Speech recognition unavailable here'
                        : 'Voice listener'
                    : 'Speech preview'}
                </p>
                <p className="mt-0.5 truncate text-sm text-[#111318] dark:text-[#F3F4F6]">
                  {settings.strictOfflineMode
                    ? 'Strict Offline Mode on — audio stays 100% on device'
                    : voiceNote
                      ? voiceNote
                      : !settings.voiceEnabled
                        ? 'Offline claps active · Voice phrases opt-in'
                        : isArmed
                          ? transcript || 'Say "OK Google", "phone", or "mobile"...'
                          : 'Start listening to hear live voice phrases'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('triggers')}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 text-sm font-medium text-[#111318] hover:text-[#E54823] whitespace-nowrap dark:text-[#E5E7EB] dark:hover:text-[#E54823]"
              >
                <span>Tune</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Quick trigger toggles separated by hairline dividers */}
          <div className="mt-2 divide-y divide-[#ECEEF2] dark:divide-[#242934]">
            <div className="flex items-center justify-between gap-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3.5">
                <Hand className="h-5 w-5 shrink-0 text-[#5A6270] dark:text-[#9CA3AF]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Clap detection
                  </p>
                  <p className="truncate text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    {settings.clapCount} {settings.clapCount === 1 ? 'clap' : 'claps'} · Sensitivity {settings.clapSensitivity}%
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.clapEnabled}
                onChange={(val) => onUpdateSettings({ clapEnabled: val })}
                label="Toggle clap detection"
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3.5">
                <Mic className="h-5 w-5 shrink-0 text-[#5A6270] dark:text-[#9CA3AF]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    "OK Google"
                  </p>
                  <p className="truncate text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    Also matches "Okay Google" and "Hey Google"
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.voiceEnabled && okGoogleEnabled && !settings.strictOfflineMode}
                disabled={settings.strictOfflineMode}
                onChange={(val) => {
                  if (val && !settings.voiceEnabled) {
                    onRequestVoiceEnable(['ok-google']);
                    return;
                  }
                  onToggleBuiltInPhrase('ok-google', val);
                }}
                label="Toggle OK Google trigger"
              />
            </div>

            <div className="flex items-center justify-between gap-4 pt-3.5">
              <div className="flex min-w-0 items-center gap-3.5">
                <Smartphone className="h-5 w-5 shrink-0 text-[#5A6270] dark:text-[#9CA3AF]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    "Phone" or "Mobile"
                  </p>
                  <p className="truncate text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    {settings.strictOfflineMode
                      ? 'Paused in Strict Offline Mode'
                      : 'Opt-in voice trigger when calling out your device'}
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.voiceEnabled && phoneOrMobileEnabled && !settings.strictOfflineMode}
                disabled={settings.strictOfflineMode}
                onChange={(val) => {
                  if (val && !settings.voiceEnabled) {
                    onRequestVoiceEnable(['phone', 'mobile']);
                    return;
                  }
                  onToggleBuiltInPhrase('phone', val);
                  onToggleBuiltInPhrase('mobile', val);
                }}
                label="Toggle phone and mobile voice trigger"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Bottom 3-column output summary row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('alert')}
          className="group flex items-start justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-5 text-left transition-colors hover:border-[#C8CDD6] dark:border-[#262B36] dark:bg-[#161920] dark:hover:border-[#3A4150]"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              <Volume2 className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <span>{settings.alertMode === 'ringtone' ? 'Ringtone' : 'Notification tone'}</span>
            </div>
            <p className="mt-2 truncate font-display text-base font-semibold text-[#111318] dark:text-white">
              {toneLabel}
            </p>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
              Volume {settings.volume}% · {settings.autoStopSeconds === 0 ? 'Manual stop' : `${settings.autoStopSeconds}s auto-stop`}
            </p>
          </div>
          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('alert')}
          className="group flex items-start justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-5 text-left transition-colors hover:border-[#C8CDD6] dark:border-[#262B36] dark:bg-[#161920] dark:hover:border-[#3A4150]"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              <Smartphone className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <span>Vibration</span>
            </div>
            <p className="mt-2 truncate font-display text-base font-semibold text-[#111318] dark:text-white">
              {settings.vibrationEnabled ? vibLabel : 'Disabled'}
            </p>
            <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              {settings.vibrationEnabled ? 'Synced with alert tone' : 'Tap to turn on vibration'}
            </p>
          </div>
          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('alert')}
          className="group flex items-start justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white p-5 text-left transition-colors hover:border-[#C8CDD6] dark:border-[#262B36] dark:bg-[#161920] dark:hover:border-[#3A4150]"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              <Flashlight className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <span>Camera Flash</span>
            </div>
            <p className="mt-2 truncate font-display text-base font-semibold text-[#111318] dark:text-white">
              {flashLabel}
            </p>
            <p className="mt-0.5 text-xs capitalize text-[#6B7280] dark:text-[#9CA3AF]">
              {settings.flashCadence === 'double'
                ? 'Double blink pattern'
                : settings.flashCadence === 'strobe'
                  ? 'Fast strobe pattern'
                  : settings.flashCadence === 'sos'
                    ? 'SOS Morse pattern'
                    : 'Steady continuous beam'}
            </p>
          </div>
          <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#9CA3AF] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </button>
      </div>

      {/* Screen-Off Background Guard (native Android APK service + honest OS guidance) */}
      <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              <ShieldCheck className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <span>Screen-Off Background Guard</span>
            </div>
            <h2 className="mt-1.5 font-display text-lg font-semibold text-[#111318] dark:text-white">
              {nativeStatus?.isNativeAndroid
                ? nativeStatus.serviceRunning
                  ? 'Listening even with screen off'
                  : 'Keep offline clap detection active when locked'
                : 'Runs natively inside the PingBack Android APK'}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#5A6270] dark:text-[#9CA3AF]">
              {nativeStatus?.isNativeAndroid
                ? 'Uses an on-device Android foreground service to detect claps while your phone sleeps, then rings your real default tone with vibration, rear LED torch, and a lock-screen alert. Zero audio leaves your phone.'
                : 'Mobile browsers automatically pause the microphone the moment your screen turns off. Install PingBack-Android.apk from GitHub Releases to enable native screen-off offline clap detection, your real default ringtone, LED torch, and battery exemption.'}
            </p>
          </div>

          {nativeStatus?.isNativeAndroid && (
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              {nativeStatus.alertActive && (
                <button
                  type="button"
                  onClick={onStopNativeAlert}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#F2C3B8] bg-[#FFF4F1] px-4 py-2 text-sm font-semibold text-[#9C2A10] transition-colors hover:bg-[#FFE6E0] whitespace-nowrap dark:border-[#6A2B1F] dark:bg-[#2A1410] dark:text-[#FCA997]"
                >
                  Stop Alert
                </button>
              )}
              <button
                type="button"
                disabled={nativeBusy}
                onClick={onToggleNativeGuard}
                className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
                  nativeStatus.serviceRunning
                    ? 'bg-[#E54823] text-white hover:bg-[#CC3D1C]'
                    : 'bg-[#111318] text-white hover:bg-[#232833] dark:bg-white dark:text-[#111318] dark:hover:bg-[#E5E7EB]'
                }`}
              >
                {nativeBusy
                  ? 'Updating...'
                  : nativeStatus.serviceRunning
                    ? 'Turn Off Screen-Off Guard'
                    : 'Turn On Screen-Off Guard'}
              </button>
            </div>
          )}
        </div>

        {nativeStatus?.isNativeAndroid && (
          <div className="mt-5 flex flex-col gap-3 border-t border-[#ECEEF2] pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-[#242934]">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#5A6270] dark:text-[#9CA3AF]">
              <span className="inline-flex items-center gap-1.5">
                <BatteryCharging className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                {nativeStatus.batteryUnrestricted
                  ? 'Battery: Unrestricted'
                  : 'Battery: Restricted — may pause listening'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Device Admin: {nativeStatus.deviceAdminActive ? 'Active' : 'Off'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!nativeStatus.batteryUnrestricted && (
                <button
                  type="button"
                  onClick={onRequestBatteryExemption}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-4 py-2 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#ECEFF3] whitespace-nowrap dark:border-[#2C313B] dark:bg-[#1E222C] dark:text-[#F3F4F6] dark:hover:bg-[#262B37]"
                >
                  Allow Unrestricted Battery
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('find')}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-4 py-2 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#ECEFF3] whitespace-nowrap dark:border-[#2C313B] dark:bg-[#1E222C] dark:text-[#F3F4F6] dark:hover:bg-[#262B37]"
              >
                Permissions &amp; Admin
              </button>
              <button
                type="button"
                onClick={onTestNativeRingtone}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-4 py-2 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#ECEFF3] whitespace-nowrap dark:border-[#2C313B] dark:bg-[#1E222C] dark:text-[#F3F4F6] dark:hover:bg-[#262B37]"
              >
                Test Default Phone Ringtone
              </button>
            </div>
          </div>
        )}

        {nativeFeedback && (
          <p className="mt-3 text-xs font-medium text-[#E54823]">{nativeFeedback}</p>
        )}

        <div className="mt-5 border-t border-[#ECEEF2] pt-4 text-xs leading-relaxed text-[#6B7280] dark:border-[#242934] dark:text-[#9CA3AF]">
          <span className="font-semibold text-[#111318] dark:text-[#E5E7EB]">
            About “OK Google” & Gemini with screen off:
          </span>{' '}
          Android reserves always-on screen-off hotword listening strictly for the built-in system assistant. To wake Google/Gemini while locked, turn on{' '}
          <span className="font-medium text-[#111318] dark:text-[#E5E7EB]">
            Google app → Settings → Gemini / Google Assistant → Hey Google & Voice Match
          </span>
          . PingBack keeps offline clap detection running while locked inside the APK, and listens for opt-in phrases (“OK Google”, “phone”, “mobile”) while open on screen.
        </div>
      </section>
    </div>
  );
};
