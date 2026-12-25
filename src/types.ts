export type NavTab = 'monitor' | 'triggers' | 'alert' | 'find' | 'history';

export type AlertMode = 'ringtone' | 'notification';

export type TonePresetId =
  | 'classic-ring'
  | 'marimba'
  | 'alert-siren'
  | 'double-ping'
  | 'sonar-beacon'
  | 'custom';

export type VibrationPatternId = 'pulse' | 'sos' | 'heartbeat' | 'buzz';

export type FlashCadenceId = 'strobe' | 'double' | 'steady' | 'sos';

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
  voiceConsentAccepted: boolean;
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

  // Anti-theft & personal security (Hammer Security–style, 100% on-device)
  motionAlarmEnabled: boolean;
  motionSensitivity: number; // 1 (hard shake) to 100 (gentle pickup)
  collisionAlarmEnabled: boolean;
  collisionSensitivity: number; // 1 (heavy impact) to 100 (moderate bump)
  chargerAlarmEnabled: boolean;
  intruderSelfieEnabled: boolean;
  lowBatterySnapshotEnabled: boolean;
  emergencyContact: string;
  trustedContacts: TrustedContact[];
  sosMessage: string;

  // Device ergonomics & privacy
  keepAwake: boolean;
  strictOfflineMode: boolean;
  requirePinToStopAlert: boolean;
  requirePinForSecurity: boolean;
  theme: 'light' | 'dark';
}

export interface TrustedContact {
  id: string;
  name: string;
  phone: string;
  relation?: string;
}

export interface DeviceIdentity {
  deviceModel: string;
  imei1: string;
  imei2: string;
  serialNumber: string;
  carrierNote: string;
  updatedAt: number;
}

export interface PinVerifier {
  saltHex: string;
  hashHex: string;
  iterations: number;
  length: number;
  updatedAt: number;
}

export interface RecoveryCard {
  ownerName: string;
  backupContact: string;
  returnMessage: string;
  showOnAlert: boolean;
}

export interface GpsSnapshot {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAt: number;
}

export interface FindChecklistState {
  locationEnabled: boolean;
  findMyDeviceOn: boolean;
  offlineFindingOn: boolean;
  lockScreenInfoSet: boolean;
  otpHiddenOnLock: boolean;
  simPinEnabled: boolean;
}

export interface GeminiPresetSuggestion {
  presetName: string;
  rationale: string;
  clapSensitivity: number;
  clapCount: 1 | 2 | 3;
  clapWindowMs: 1000 | 1500 | 2000;
  alertMode: AlertMode;
  tonePreset: Exclude<TonePresetId, 'custom'>;
  vibrationPattern: VibrationPatternId;
  flashCadence: FlashCadenceId;
  volume: number;
  autoStopSeconds: AutoStopDuration;
}

export interface GeminiRecoveryPlan {
  summary: string;
  steps: string[];
  lockScreenMessage: string;
}

export interface IntruderSnapshot {
  id: string;
  reason: string;
  timestamp: number;
  dataUrl: string;
}

export interface AudioEvidenceClip {
  id: string;
  reason: string;
  timestamp: number;
  durationSec: number;
  mimeType: string;
  blob: Blob;
}

export type TriggerSource =
  | 'clap'
  | 'voice'
  | 'motion'
  | 'collision'
  | 'charger'
  | 'sos'
  | 'intruder'
  | 'duress'
  | 'test';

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

export const DEFAULT_RECOVERY_CARD: RecoveryCard = {
  ownerName: '',
  backupContact: '',
  returnMessage: 'This phone is misplaced. Please contact my backup number or email to return it.',
  showOnAlert: true,
};

export const DEFAULT_DEVICE_IDENTITY: DeviceIdentity = {
  deviceModel: '',
  imei1: '',
  imei2: '',
  serialNumber: '',
  carrierNote: '',
  updatedAt: 0,
};

export const DEFAULT_FIND_CHECKLIST: FindChecklistState = {
  locationEnabled: false,
  findMyDeviceOn: false,
  offlineFindingOn: false,
  lockScreenInfoSet: false,
  otpHiddenOnLock: false,
  simPinEnabled: false,
};

export const DEFAULT_SETTINGS: PingBackSettings = {
  clapEnabled: true,
  clapSensitivity: 62,
  clapCount: 2,
  clapWindowMs: 1500,
  voiceEnabled: false,
  voiceConsentAccepted: false,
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

  motionAlarmEnabled: false,
  motionSensitivity: 60,
  collisionAlarmEnabled: false,
  collisionSensitivity: 55,
  chargerAlarmEnabled: false,
  intruderSelfieEnabled: false,
  lowBatterySnapshotEnabled: true,
  emergencyContact: '',
  trustedContacts: [],
  sosMessage: 'Emergency! Please call me or check my last location.',

  keepAwake: true,
  strictOfflineMode: false,
  requirePinToStopAlert: false,
  requirePinForSecurity: true,
  theme: 'light',
};
