export type NavTab = 'monitor' | 'triggers' | 'alert' | 'history';

export type AlertMode = 'ringtone' | 'notification';

export type TonePresetId =
  | 'classic-ring'
  | 'marimba'
  | 'alert-siren'
  | 'double-ping'
  | 'sonar-beacon'
  | 'custom';

export type VibrationPatternId = 'pulse' | 'sos' | 'heartbeat' | 'buzz';

export type FlashCadenceId = 'strobe' | 'double' | 'steady';

export type AutoStopDuration = 15 | 30 | 60 | 0; // 0 = manual stop

export interface TonePreset {
  id: Exclude<TonePresetId, 'custom'>;
  name: string;
  description: string;
  recommendedMode: AlertMode;
}

export interface VibrationPreset {
  id: VibrationPatternId;
  name: string;
  description: string;
  pattern: number[];
  cycleMs: number;
}

export interface VoicePhrase {
  id: string;
  label: string;
  phrase: string;
  aliases: string[];
  enabled: boolean;
  builtIn: boolean;
}

export interface PingBackSettings {
  // Triggers
  clapEnabled: boolean;
  clapSensitivity: number; // 1 (least sensitive / loud clap) to 100 (most sensitive)
  clapCount: 1 | 2 | 3;
  clapWindowMs: 1000 | 1500 | 2000;
  voiceEnabled: boolean;
  voiceLanguage: string;
  voicePhrases: VoicePhrase[];

  // Alert output
  alertMode: AlertMode;
  tonePreset: TonePresetId;
  customToneName: string | null;
  volume: number; // 0 to 100
  autoStopSeconds: AutoStopDuration;

  vibrationEnabled: boolean;
  vibrationPattern: VibrationPatternId;

  cameraTorchEnabled: boolean;
  screenFlashEnabled: boolean;
  flashCadence: FlashCadenceId;

  // Device ergonomics
  keepAwake: boolean;
  theme: 'light' | 'dark';
}

export type TriggerSource = 'clap' | 'voice' | 'test';

export interface ActiveAlertInfo {
  id: string;
  source: TriggerSource;
  detail: string;
  startedAt: number;
  peakLevel?: number;
}

export interface HistoryEntry {
  id: string;
  source: TriggerSource;
  detail: string;
  timestamp: number;
  durationSec: number;
  peakLevel?: number;
}

export const TONE_PRESETS: TonePreset[] = [
  {
    id: 'classic-ring',
    name: 'Classic Phone Ring',
    description: 'Traditional loud dual-tone bell ring',
    recommendedMode: 'ringtone',
  },
  {
    id: 'marimba',
    name: 'Bright Marimba',
    description: 'Clear ascending smartphone ringtone',
    recommendedMode: 'ringtone',
  },
  {
    id: 'alert-siren',
    name: 'High-Visibility Siren',
    description: 'Sweeping high-contrast locator tone',
    recommendedMode: 'ringtone',
  },
  {
    id: 'double-ping',
    name: 'Notification Chime',
    description: 'Crisp double-bell notification ping',
    recommendedMode: 'notification',
  },
  {
    id: 'sonar-beacon',
    name: 'Sonar Beacon',
    description: 'Deep penetrating locator pulse',
    recommendedMode: 'notification',
  },
];

export const VIBRATION_PRESETS: VibrationPreset[] = [
  {
    id: 'pulse',
    name: 'Strong Pulse',
    description: 'Steady long buzz bursts',
    pattern: [550, 200, 550, 200],
    cycleMs: 1500,
  },
  {
    id: 'sos',
    name: 'SOS Pattern',
    description: 'Short-short-short, long-long-long',
    pattern: [180, 100, 180, 100, 180, 250, 500, 150, 500, 150, 500, 350],
    cycleMs: 3110,
  },
  {
    id: 'heartbeat',
    name: 'Double Beat',
    description: 'Quick double tap every second',
    pattern: [200, 110, 380, 480],
    cycleMs: 1170,
  },
  {
    id: 'buzz',
    name: 'Notification Buzz',
    description: 'Classic brief twin vibration',
    pattern: [260, 140, 260, 640],
    cycleMs: 1300,
  },
];

export const DEFAULT_VOICE_PHRASES: VoicePhrase[] = [
  {
    id: 'ok-google',
    label: 'OK Google',
    phrase: 'ok google',
    aliases: ['okay google', 'hey google', 'ok goggle', 'ok googol', 'okay goggle', 'ok goog'],
    enabled: true,
    builtIn: true,
  },
  {
    id: 'phone',
    label: 'Phone',
    phrase: 'phone',
    aliases: ['my phone', 'fone', 'find phone', 'where is my phone'],
    enabled: true,
    builtIn: true,
  },
  {
    id: 'mobile',
    label: 'Mobile',
    phrase: 'mobile',
    aliases: ['my mobile', 'find mobile', 'where is my mobile', 'mobail'],
    enabled: true,
    builtIn: true,
  },
];

export const DEFAULT_SETTINGS: PingBackSettings = {
  clapEnabled: true,
  clapSensitivity: 62,
  clapCount: 2,
  clapWindowMs: 1500,
  voiceEnabled: true,
  voiceLanguage: 'en-US',
  voicePhrases: DEFAULT_VOICE_PHRASES,

  alertMode: 'ringtone',
  tonePreset: 'classic-ring',
  customToneName: null,
  volume: 90,
  autoStopSeconds: 30,

  vibrationEnabled: true,
  vibrationPattern: 'pulse',

  cameraTorchEnabled: true,
  screenFlashEnabled: true,
  flashCadence: 'strobe',

  keepAwake: true,
  theme: 'light',
};
