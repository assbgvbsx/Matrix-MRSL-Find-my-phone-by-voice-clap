import {
  DEFAULT_FIND_CHECKLIST,
  DEFAULT_RECOVERY_CARD,
  DEFAULT_SETTINGS,
  DEFAULT_VOICE_PHRASES,
  FindChecklistState,
  GpsSnapshot,
  HistoryEntry,
  PinVerifier,
  PingBackSettings,
  RecoveryCard,
} from '../types';

const SETTINGS_KEY = 'pingback_settings_v1';
const HISTORY_KEY = 'pingback_history_v1';
const RECOVERY_KEY = 'pingback_recovery_card_v1';
const GPS_KEY = 'pingback_gps_snapshot_v1';
const PIN_KEY = 'pingback_pin_verifier_v1';
const CHECKLIST_KEY = 'pingback_find_checklist_v1';
const MAX_HISTORY = 50;

const DB_NAME = 'pingback_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'custom_tones';
const CUSTOM_TONE_KEY = 'default_ringtone';

export function loadSettings(): PingBackSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PingBackSettings>;
    const mergedPhrases =
      Array.isArray(parsed.voicePhrases) && parsed.voicePhrases.length > 0
        ? parsed.voicePhrases
        : DEFAULT_VOICE_PHRASES;

    // Enforce safe privacy invariant: voice requires explicit consent
    const voiceConsentAccepted = Boolean(parsed.voiceConsentAccepted);
    const strictOfflineMode = Boolean(parsed.strictOfflineMode);
    const voiceEnabled = !strictOfflineMode && voiceConsentAccepted && Boolean(parsed.voiceEnabled);

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      voiceConsentAccepted,
      strictOfflineMode,
      voiceEnabled,
      voicePhrases: mergedPhrases,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: PingBackSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]).slice(0, MAX_HISTORY) : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY)));
  } catch {
    // Ignore storage failures
  }
}

export function loadRecoveryCard(): RecoveryCard {
  try {
    const raw = window.localStorage.getItem(RECOVERY_KEY);
    if (!raw) return DEFAULT_RECOVERY_CARD;
    const parsed = JSON.parse(raw) as Partial<RecoveryCard>;
    return {
      ownerName: typeof parsed.ownerName === 'string' ? parsed.ownerName : '',
      backupContact: typeof parsed.backupContact === 'string' ? parsed.backupContact : '',
      returnMessage:
        typeof parsed.returnMessage === 'string'
          ? parsed.returnMessage
          : DEFAULT_RECOVERY_CARD.returnMessage,
      showOnAlert: parsed.showOnAlert !== false,
    };
  } catch {
    return DEFAULT_RECOVERY_CARD;
  }
}

export function saveRecoveryCard(card: RecoveryCard): void {
  try {
    window.localStorage.setItem(RECOVERY_KEY, JSON.stringify(card));
  } catch {
    // Ignore storage failures
  }
}

export function loadGpsSnapshot(): GpsSnapshot | null {
  try {
    const raw = window.localStorage.getItem(GPS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GpsSnapshot>;
    if (
      typeof parsed.latitude !== 'number' ||
      typeof parsed.longitude !== 'number' ||
      !Number.isFinite(parsed.latitude) ||
      !Number.isFinite(parsed.longitude)
    ) {
      return null;
    }
    return {
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      accuracyMeters: typeof parsed.accuracyMeters === 'number' ? parsed.accuracyMeters : 0,
      capturedAt: typeof parsed.capturedAt === 'number' ? parsed.capturedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveGpsSnapshot(snapshot: GpsSnapshot): void {
  try {
    window.localStorage.setItem(GPS_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage failures
  }
}

export function clearGpsSnapshot(): void {
  try {
    window.localStorage.removeItem(GPS_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function loadPinVerifier(): PinVerifier | null {
  try {
    const raw = window.localStorage.getItem(PIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PinVerifier>;
    if (
      typeof parsed.saltHex !== 'string' ||
      typeof parsed.hashHex !== 'string' ||
      typeof parsed.iterations !== 'number'
    ) {
      return null;
    }
    return {
      saltHex: parsed.saltHex,
      hashHex: parsed.hashHex,
      iterations: parsed.iterations,
      length: typeof parsed.length === 'number' ? parsed.length : 4,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function savePinVerifier(verifier: PinVerifier): void {
  try {
    window.localStorage.setItem(PIN_KEY, JSON.stringify(verifier));
  } catch {
    // Ignore storage failures
  }
}

export function clearPinVerifier(): void {
  try {
    window.localStorage.removeItem(PIN_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function loadFindChecklist(): FindChecklistState {
  try {
    const raw = window.localStorage.getItem(CHECKLIST_KEY);
    if (!raw) return DEFAULT_FIND_CHECKLIST;
    const parsed = JSON.parse(raw) as Partial<FindChecklistState>;
    return {
      locationEnabled: Boolean(parsed.locationEnabled),
      findMyDeviceOn: Boolean(parsed.findMyDeviceOn),
      offlineFindingOn: Boolean(parsed.offlineFindingOn),
      lockScreenInfoSet: Boolean(parsed.lockScreenInfoSet),
    };
  } catch {
    return DEFAULT_FIND_CHECKLIST;
  }
}

export function saveFindChecklist(state: FindChecklistState): void {
  try {
    window.localStorage.setItem(CHECKLIST_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage failures
  }
}

function openAudioDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open audio store'));
  });
}

export async function saveCustomToneFile(file: File): Promise<void> {
  const db = await openAudioDB();
  const buffer = await file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ name: file.name, type: file.type, data: buffer }, CUSTOM_TONE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save custom tone'));
  });
}

export async function loadCustomToneBlob(): Promise<{ name: string; blob: Blob } | null> {
  try {
    const db = await openAudioDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(CUSTOM_TONE_KEY);
      req.onsuccess = () => {
        const record = req.result as { name: string; type: string; data: ArrayBuffer } | undefined;
        if (!record || !record.data) {
          resolve(null);
          return;
        }
        resolve({
          name: record.name,
          blob: new Blob([record.data], { type: record.type || 'audio/mpeg' }),
        });
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function deleteCustomToneFile(): Promise<void> {
  try {
    const db = await openAudioDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(CUSTOM_TONE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore errors
  }
}

export async function wipeAllLocalData(): Promise<void> {
  try {
    window.localStorage.removeItem(SETTINGS_KEY);
    window.localStorage.removeItem(HISTORY_KEY);
    window.localStorage.removeItem(RECOVERY_KEY);
    window.localStorage.removeItem(GPS_KEY);
    window.localStorage.removeItem(PIN_KEY);
    window.localStorage.removeItem(CHECKLIST_KEY);
  } catch {
    // Ignore storage failures
  }
  await deleteCustomToneFile();
}
