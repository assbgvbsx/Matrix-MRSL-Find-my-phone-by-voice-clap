import React, { useState } from 'react';
import { Hand, Mic, Plus, Trash2 } from 'lucide-react';
import { AcousticMetrics, sensitivityToThreshold } from '../lib/clapDetector';
import { PingBackSettings, VoicePhrase } from '../types';
import { AcousticMeter } from './AcousticMeter';
import { ToggleSwitch } from './ToggleSwitch';

interface TriggersViewProps {
  settings: PingBackSettings;
  isArmed: boolean;
  metrics: AcousticMetrics | null;
  speechSupported: boolean;
  transcript: string;
  onToggleArm: () => void;
  onUpdateSettings: (patch: Partial<PingBackSettings>) => void;
  onRequestVoiceEnable: (phraseIds?: string[]) => void;
}

const LANGUAGES = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-IN', label: 'English (India)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'hi-IN', label: 'Hindi / Hinglish' },
];

export const TriggersView: React.FC<TriggersViewProps> = ({
  settings,
  isArmed,
  metrics,
  speechSupported,
  transcript,
  onToggleArm,
  onUpdateSettings,
  onRequestVoiceEnable,
}) => {
  const [newPhrase, setNewPhrase] = useState('');
  const [phraseError, setPhraseError] = useState<string | null>(null);

  const togglePhrase = (id: string, enabled: boolean) => {
    const updated = settings.voicePhrases.map((p) =>
      p.id === id ? { ...p, enabled } : p
    );
    onUpdateSettings({ voicePhrases: updated });
  };

  const addCustomPhrase = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newPhrase.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2) {
      setPhraseError('Enter at least 2 characters.');
      return;
    }
    const lower = cleaned.toLowerCase();
    if (settings.voicePhrases.some((p) => p.phrase.toLowerCase() === lower)) {
      setPhraseError('That phrase is already in your list.');
      return;
    }
    const item: VoicePhrase = {
      id: `custom-${Date.now()}`,
      label: cleaned,
      phrase: lower,
      aliases: [],
      enabled: true,
      builtIn: false,
    };
    onUpdateSettings({ voicePhrases: [...settings.voicePhrases, item] });
    setNewPhrase('');
    setPhraseError(null);
  };

  const removeCustomPhrase = (id: string) => {
    onUpdateSettings({
      voicePhrases: settings.voicePhrases.filter((p) => p.id !== id),
    });
  };

  const thresholdPct = Math.round(sensitivityToThreshold(settings.clapSensitivity) * 100);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Clap Trigger Calibration */}
      <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8 lg:col-span-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              <Hand className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <span>Acoustic trigger</span>
            </div>
            <h2 className="font-display mt-1.5 text-xl font-semibold text-[#111318] dark:text-white">
              Clap Detection
            </h2>
            <p className="mt-1 text-sm text-[#5A6270] dark:text-[#9CA3AF]">
              Matches sharp hand claps above your room noise while filtering steady chatter.
            </p>
          </div>
          <ToggleSwitch
            checked={settings.clapEnabled}
            onChange={(val) => onUpdateSettings({ clapEnabled: val })}
            label="Enable clap detection"
          />
        </div>

        <div className="mt-6 rounded-2xl bg-[#F5F6F8] p-3 dark:bg-[#0D0F13]">
          <AcousticMeter
            isArmed={isArmed}
            metrics={metrics}
            sensitivity={settings.clapSensitivity}
            darkMode={settings.theme === 'dark'}
            height={118}
          />
          {!isArmed && (
            <div className="mt-2 flex items-center justify-between px-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              <span>Turn on listener to test claps live</span>
              <button
                type="button"
                onClick={onToggleArm}
                className="font-semibold text-[#E54823] hover:underline"
              >
                Start listening
              </button>
            </div>
          )}
        </div>

        <div className="mt-6 space-y-6">
          {/* Sensitivity Slider */}
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label
                htmlFor="clap-sensitivity"
                className="text-sm font-medium text-[#111318] dark:text-white"
              >
                Sensitivity
              </label>
              <span className="font-mono text-xs tabular-nums text-[#5A6270] dark:text-[#9CA3AF]">
                {settings.clapSensitivity}% · Trigger at {thresholdPct}% peak
              </span>
            </div>
            <input
              id="clap-sensitivity"
              type="range"
              min={1}
              max={100}
              value={settings.clapSensitivity}
              onChange={(e) => onUpdateSettings({ clapSensitivity: Number(e.target.value) })}
              style={{
                background: `linear-gradient(to right, #E54823 ${settings.clapSensitivity}%, ${settings.theme === 'dark' ? '#2A303C' : '#DCE0E6'} ${settings.clapSensitivity}%)`,
              }}
              className="ping-slider mt-3 w-full cursor-pointer"
            />
            <div className="mt-1.5 flex justify-between text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              <span>Loud clap only</span>
              <span>Gentle clap</span>
            </div>
          </div>

          {/* Required clap count */}
          <div>
            <p className="text-sm font-medium text-[#111318] dark:text-white">Claps required</p>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl bg-[#F2F4F7] p-1 dark:bg-[#0D0F13]">
              {([1, 2, 3] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onUpdateSettings({ clapCount: count })}
                  className={`min-h-[42px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    settings.clapCount === count
                      ? 'bg-white text-[#111318] shadow-sm dark:bg-[#232833] dark:text-white'
                      : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF] dark:hover:text-white'
                  }`}
                >
                  {count} {count === 1 ? 'Clap' : 'Claps'}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              2 claps prevents accidental false alarms from doors or taps.
            </p>
          </div>

          {/* Detection window */}
          <div>
            <p className="text-sm font-medium text-[#111318] dark:text-white">Max gap between claps</p>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl bg-[#F2F4F7] p-1 dark:bg-[#0D0F13]">
              {([1000, 1500, 2000] as const).map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => onUpdateSettings({ clapWindowMs: ms })}
                  className={`min-h-[42px] rounded-lg font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                    settings.clapWindowMs === ms
                      ? 'bg-white text-[#111318] shadow-sm dark:bg-[#232833] dark:text-white'
                      : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF] dark:hover:text-white'
                  }`}
                >
                  {(ms / 1000).toFixed(1)}s
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Voice Trigger Phrases */}
      <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8 lg:col-span-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              <Mic className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <span>Voice trigger</span>
            </div>
            <h2 className="font-display mt-1.5 text-xl font-semibold text-[#111318] dark:text-white">
              Wake Phrases
            </h2>
            <p className="mt-1 text-sm text-[#5A6270] dark:text-[#9CA3AF]">
              Speak any enabled word to immediately activate your phone alert.
            </p>
          </div>
          <ToggleSwitch
            checked={settings.voiceEnabled && !settings.strictOfflineMode}
            disabled={settings.strictOfflineMode}
            onChange={(val) => {
              if (val) {
                onRequestVoiceEnable();
              } else {
                onUpdateSettings({ voiceEnabled: false });
              }
            }}
            label="Enable voice phrase triggers"
          />
        </div>

        <div className="mt-4 rounded-xl bg-[#F5F6F8] px-4 py-3 text-xs leading-relaxed text-[#4B5362] dark:bg-[#0D0F13] dark:text-[#CBD5E1]">
          {settings.strictOfflineMode
            ? 'Strict Offline Privacy Mode is on. Voice triggers are paused so audio stays 100% on this device.'
            : 'Opt-in notice: Clap detection runs fully offline on your phone. Enabling voice phrases uses your browser speech engine, which may send spoken audio to the browser provider—never to PingBack servers or Gemini.'}
        </div>

        {!speechSupported && (
          <div className="mt-4 rounded-xl border border-[#F3D19E] bg-[#FFF8EE] px-4 py-3 text-sm text-[#8A4B08] dark:border-[#6B4A1D] dark:bg-[#2B2012] dark:text-[#FCD392]">
            This browser does not expose Speech Recognition. Try Chrome on Android or desktop for voice triggers — clap detection works everywhere.
          </div>
        )}

        {/* Language selector */}
        <div className="mt-5 flex items-center justify-between gap-4 border-b border-[#ECEEF2] pb-4 dark:border-[#242934]">
          <label
            htmlFor="voice-lang"
            className="text-sm font-medium text-[#111318] dark:text-white"
          >
            Speech language
          </label>
          <select
            id="voice-lang"
            value={settings.voiceLanguage}
            onChange={(e) => onUpdateSettings({ voiceLanguage: e.target.value })}
            className="min-h-[40px] rounded-lg border border-[#D8DCE3] bg-[#F8F9FB] px-3 py-1.5 text-sm text-[#111318] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        {/* Phrase list */}
        <div className="mt-1 divide-y divide-[#ECEEF2] dark:divide-[#242934]">
          {settings.voicePhrases.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 py-3.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#111318] dark:text-white">
                  "{item.label}"
                </p>
                <p className="truncate text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  {item.builtIn
                    ? item.aliases.length > 0
                      ? `Matches: ${item.aliases.slice(0, 3).join(', ')}`
                      : 'Built-in trigger phrase'
                    : 'Custom phrase'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {!item.builtIn && (
                  <button
                    type="button"
                    onClick={() => removeCustomPhrase(item.id)}
                    aria-label={`Remove ${item.label}`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#FFF4F1] hover:text-[#E54823] dark:text-[#9CA3AF] dark:hover:bg-[#2A1410]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <ToggleSwitch
                  checked={item.enabled}
                  onChange={(val) => togglePhrase(item.id, val)}
                  label={`Toggle phrase ${item.label}`}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Add custom phrase */}
        <form onSubmit={addCustomPhrase} className="mt-5 border-t border-[#ECEEF2] pt-5 dark:border-[#242934]">
          <label
            htmlFor="custom-phrase"
            className="block text-sm font-medium text-[#111318] dark:text-white"
          >
            Add custom phrase
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="custom-phrase"
              type="text"
              value={newPhrase}
              onChange={(e) => {
                setNewPhrase(e.target.value);
                if (phraseError) setPhraseError(null);
              }}
              placeholder="e.g. where are you"
              maxLength={40}
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 text-sm text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#111318] px-4 text-sm font-medium text-white transition-colors hover:bg-[#272B35] whitespace-nowrap dark:bg-white dark:text-[#111318] dark:hover:bg-[#E5E7EB]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
          {phraseError && (
            <p className="mt-1.5 text-xs text-[#C63614] dark:text-[#FCA997]">{phraseError}</p>
          )}
        </form>

        {isArmed && transcript && (
          <div className="mt-5 rounded-xl bg-[#F5F6F8] px-4 py-3 dark:bg-[#0D0F13]">
            <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              Live heard phrase
            </p>
            <p className="mt-0.5 text-sm text-[#111318] dark:text-white">{transcript}</p>
          </div>
        )}
      </section>
    </div>
  );
};
