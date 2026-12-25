import React, { useRef, useState } from 'react';
import {
  BellRing,
  Check,
  Flashlight,
  Play,
  Smartphone,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { alertEngine, AlertCapabilities } from '../lib/alertEngine';
import { deleteCustomToneFile, saveCustomToneFile } from '../lib/storage';
import {
  AutoStopDuration,
  FlashCadenceId,
  PingBackSettings,
  TONE_PRESETS,
  TonePresetId,
  VIBRATION_PRESETS,
} from '../types';
import { ToggleSwitch } from './ToggleSwitch';

interface AlertViewProps {
  settings: PingBackSettings;
  capabilities: AlertCapabilities;
  onUpdateSettings: (patch: Partial<PingBackSettings>) => void;
  onTestAlert: () => void;
}

export const AlertView: React.FC<AlertViewProps> = ({
  settings,
  capabilities,
  onUpdateSettings,
  onTestAlert,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [flashTestState, setFlashTestState] = useState<string | null>(null);
  const [vibFeedback, setVibFeedback] = useState<string | null>(null);
  const [previewFlashOn, setPreviewFlashOn] = useState(false);

  const handleUploadTone = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setUploadError('Please pick an audio file (.mp3, .wav, .m4a, or .ogg).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setUploadError('Audio file must be under 15 MB.');
      return;
    }
    try {
      await saveCustomToneFile(file);
      onUpdateSettings({
        tonePreset: 'custom',
        customToneName: file.name,
      });
      setUploadError(null);
      alertEngine.previewTone('custom', settings.volume);
    } catch {
      setUploadError('Could not store this audio file on your device.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRemoveCustomTone = async () => {
    await deleteCustomToneFile();
    onUpdateSettings({
      customToneName: null,
      tonePreset: settings.tonePreset === 'custom' ? 'classic-ring' : settings.tonePreset,
    });
  };

  const handleSelectTone = (id: TonePresetId) => {
    onUpdateSettings({ tonePreset: id });
    alertEngine.previewTone(id, settings.volume);
  };

  const handleTestVibration = async () => {
    const mode = await alertEngine.testVibration(settings.vibrationPattern);
    setVibFeedback(
      mode === 'native'
        ? 'Vibrating using native Android alarm motor.'
        : mode === 'browser'
          ? 'Vibrating phone now.'
          : 'Vibration is blocked in this browser. Install PingBack APK for native alarm vibration.'
    );
    window.setTimeout(() => setVibFeedback(null), 3600);
  };

  const handleTestFlash = async () => {
    setFlashTestState('Testing flash...');
    const status = await alertEngine.testFlash(settings.flashCadence, 2000, (on) => {
      if (settings.screenFlashEnabled) setPreviewFlashOn(on);
    });
    if (status === 'active') {
      setFlashTestState('Rear camera LED flash activated.');
    } else if (status === 'denied') {
      setFlashTestState('Camera permission denied — screen strobe fallback will be used.');
    } else {
      setFlashTestState('No hardware LED torch found — bright screen strobe will flash.');
    }
    window.setTimeout(() => {
      setPreviewFlashOn(false);
      setFlashTestState(null);
    }, 2800);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Ringtone / Notification Tone */}
        <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                <Volume2 className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                <span>Audio alert</span>
              </div>
              <h2 className="font-display mt-1.5 text-xl font-semibold text-[#111318] dark:text-white">
                Ringtone & Notification Tone
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F2F4F7] p-1 dark:bg-[#0D0F13]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ alertMode: 'ringtone' })}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  settings.alertMode === 'ringtone'
                    ? 'bg-white text-[#111318] shadow-sm dark:bg-[#232833] dark:text-white'
                    : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF] dark:hover:text-white'
                }`}
              >
                Ringtone
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ alertMode: 'notification' })}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  settings.alertMode === 'notification'
                    ? 'bg-white text-[#111318] shadow-sm dark:bg-[#232833] dark:text-white'
                    : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF] dark:hover:text-white'
                }`}
              >
                Notification
              </button>
            </div>
          </div>

          <div className="mt-5 divide-y divide-[#ECEEF2] dark:divide-[#242934]">
            {TONE_PRESETS.map((tone) => {
              const selected = settings.tonePreset === tone.id;
              return (
                <div key={tone.id} className="flex items-center justify-between gap-3 py-3">
                  <button
                    type="button"
                    onClick={() => handleSelectTone(tone.id)}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        selected
                          ? 'border-[#E54823] bg-[#E54823] text-white'
                          : 'border-[#C8CDD6] dark:border-[#3A4150]'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-[#111318] dark:text-white">
                        {tone.name}
                      </span>
                      <span className="block truncate text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                        {tone.description}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => alertEngine.previewTone(tone.id, settings.volume)}
                    aria-label={`Preview ${tone.name}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#4B5362] transition-colors hover:bg-[#F2F4F7] hover:text-[#111318] dark:text-[#9CA3AF] dark:hover:bg-[#232833] dark:hover:text-white"
                  >
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  </button>
                </div>
              );
            })}

            {/* Custom Uploaded Phone Ringtone */}
            <div className="pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Use your own phone ringtone
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    {settings.customToneName
                      ? `Loaded: ${settings.customToneName}`
                      : 'Upload your default .mp3, .wav, .m4a, or .ogg tone (saved locally).'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {settings.customToneName && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSelectTone('custom')}
                        className={`min-h-[40px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                          settings.tonePreset === 'custom'
                            ? 'bg-[#E54823] text-white'
                            : 'border border-[#D8DCE3] text-[#111318] hover:bg-[#F5F6F8] dark:border-[#2C313B] dark:text-white'
                        }`}
                      >
                        {settings.tonePreset === 'custom' ? 'Selected' : 'Use'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveCustomTone()}
                        aria-label="Remove uploaded ringtone"
                        className="flex h-10 w-10 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#FFF4F1] hover:text-[#E54823] dark:text-[#9CA3AF]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={(e) => void handleUploadTone(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 text-xs font-medium text-[#111318] transition-colors hover:bg-[#ECEFF3] whitespace-nowrap dark:border-[#2C313B] dark:bg-[#1E222C] dark:text-white"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{settings.customToneName ? 'Replace' : 'Upload audio'}</span>
                  </button>
                </div>
              </div>
              {uploadError && (
                <p className="mt-2 text-xs text-[#C63614] dark:text-[#FCA997]">{uploadError}</p>
              )}
            </div>
          </div>

          {/* Volume + Auto-stop */}
          <div className="mt-6 grid grid-cols-1 gap-6 border-t border-[#ECEEF2] pt-6 dark:border-[#242934] sm:grid-cols-2">
            <div>
              <div className="flex items-baseline justify-between">
                <label
                  htmlFor="alert-volume"
                  className="text-sm font-medium text-[#111318] dark:text-white"
                >
                  Alert volume
                </label>
                <span className="font-mono text-xs tabular-nums text-[#5A6270] dark:text-[#9CA3AF]">
                  {settings.volume}%
                </span>
              </div>
              <input
                id="alert-volume"
                type="range"
                min={10}
                max={100}
                value={settings.volume}
                onChange={(e) => onUpdateSettings({ volume: Number(e.target.value) })}
                style={{
                  background: `linear-gradient(to right, #E54823 ${((settings.volume - 10) / 90) * 100}%, ${settings.theme === 'dark' ? '#2A303C' : '#DCE0E6'} ${((settings.volume - 10) / 90) * 100}%)`,
                }}
                className="ping-slider mt-3 w-full cursor-pointer"
              />
            </div>

            <div>
              <p className="text-sm font-medium text-[#111318] dark:text-white">Auto-stop after</p>
              <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-[#F2F4F7] p-1 dark:bg-[#0D0F13]">
                {([15, 30, 60, 0] as AutoStopDuration[]).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onUpdateSettings({ autoStopSeconds: sec })}
                    className={`min-h-[38px] rounded-lg font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                      settings.autoStopSeconds === sec
                        ? 'bg-white text-[#111318] shadow-sm dark:bg-[#232833] dark:text-white'
                        : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {sec === 0 ? 'Off' : `${sec}s`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Vibration & Flash */}
        <div className="space-y-6 lg:col-span-5">
          {/* Vibration */}
          <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                  <Smartphone className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                  <span>Haptics</span>
                </div>
                <h2 className="font-display mt-1.5 text-lg font-semibold text-[#111318] dark:text-white">
                  Vibration
                </h2>
              </div>
              <ToggleSwitch
                checked={settings.vibrationEnabled}
                onChange={(val) => onUpdateSettings({ vibrationEnabled: val })}
                label="Enable vibration"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {VIBRATION_PRESETS.map((preset) => {
                const active = settings.vibrationPattern === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={!settings.vibrationEnabled}
                    onClick={() => {
                      onUpdateSettings({ vibrationPattern: preset.id });
                      void alertEngine.testVibration(preset.id);
                    }}
                    className={`min-h-[56px] rounded-xl border p-3 text-left transition-colors disabled:opacity-45 ${
                      active
                        ? 'border-[#E54823] bg-[#FFF5F2] text-[#111318] dark:bg-[#2A1511] dark:text-white'
                        : 'border-[#E4E7EC] bg-[#F8F9FB] text-[#111318] hover:border-[#C8CDD6] dark:border-[#262B36] dark:bg-[#0D0F13] dark:text-[#F3F4F6]'
                    }`}
                  >
                    <span className="block text-sm font-medium">{preset.name}</span>
                    <span className="block text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                      {preset.description}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                {vibFeedback ?? (capabilities.vibrationSupported ? 'Supported on this device' : 'Works best on Android mobile')}
              </p>
              <button
                type="button"
                onClick={() => void handleTestVibration()}
                className="min-h-[38px] shrink-0 rounded-lg border border-[#D8DCE3] px-3 text-xs font-medium text-[#111318] hover:bg-[#F5F6F8] whitespace-nowrap dark:border-[#2C313B] dark:text-white dark:hover:bg-[#232833]"
              >
                Test Buzz
              </button>
            </div>
          </section>

          {/* Flash & Torch */}
          <section
            className={`rounded-3xl border p-6 transition-colors duration-75 ${
              previewFlashOn
                ? 'border-[#E54823] bg-[#FFFDF9] text-[#111318]'
                : 'border-[#E4E7EC] bg-white dark:border-[#262B36] dark:bg-[#161920]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              <Flashlight className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <span>Visual beacon</span>
            </div>
            <h2 className="font-display mt-1.5 text-lg font-semibold text-[#111318] dark:text-white">
              Flash & Torch
            </h2>

            <div className="mt-3 divide-y divide-[#ECEEF2] dark:divide-[#242934]">
              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Camera LED flashlight
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    Pulses rear camera flash on supported phones
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.cameraTorchEnabled}
                  onChange={(val) => onUpdateSettings({ cameraTorchEnabled: val })}
                  label="Toggle camera LED flashlight"
                />
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Full-screen strobe flash
                  </p>
                  <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    Flashes screen bright white if face-up or no LED
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.screenFlashEnabled}
                  onChange={(val) => onUpdateSettings({ screenFlashEnabled: val })}
                  label="Toggle full-screen strobe flash"
                />
              </div>
            </div>

            <div className="mt-3">
              <p className="text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]">Flash cadence</p>
              <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-[#F2F4F7] p-1 dark:bg-[#0D0F13]">
                {([
                  { id: 'strobe', label: 'Strobe' },
                  { id: 'double', label: 'Double' },
                  { id: 'steady', label: 'Steady' },
                  { id: 'sos', label: 'SOS' },
                ] as { id: FlashCadenceId; label: string }[]).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ flashCadence: opt.id })}
                    className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      settings.flashCadence === opt.id
                        ? 'bg-white text-[#111318] shadow-sm dark:bg-[#232833] dark:text-white'
                        : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                {flashTestState ?? 'Grant camera permission once for rear LED'}
              </p>
              <button
                type="button"
                onClick={() => void handleTestFlash()}
                className="min-h-[38px] shrink-0 rounded-lg border border-[#D8DCE3] px-3 text-xs font-medium text-[#111318] hover:bg-[#F5F6F8] whitespace-nowrap dark:border-[#2C313B] dark:text-white dark:hover:bg-[#232833]"
              >
                Test Flash
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Full Combined Alert Test Banner */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#E4E7EC] bg-white px-6 py-5 sm:flex-row sm:items-center dark:border-[#262B36] dark:bg-[#161920]">
        <div>
          <p className="font-display text-base font-semibold text-[#111318] dark:text-white">
            Test the full finder alert
          </p>
          <p className="mt-0.5 text-sm text-[#5A6270] dark:text-[#9CA3AF]">
            Triggers your chosen ringtone, vibration pattern, and flash together.
          </p>
        </div>
        <button
          type="button"
          onClick={onTestAlert}
          className="inline-flex min-h-[48px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#E54823] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#CC3D1C] sm:w-auto whitespace-nowrap"
        >
          <BellRing className="h-4 w-4" aria-hidden="true" />
          <span>Preview Full Alert</span>
        </button>
      </div>
    </div>
  );
};
