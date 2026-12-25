import {
  AudioEvidenceClip,
  DEFAULT_DEVICE_IDENTITY,
  DEFAULT_FIND_CHECKLIST,
  DEFAULT_RECOVERY_CARD,
  DEFAULT_SETTINGS,
  DEFAULT_VOICE_PHRASES,
  DeviceIdentity,
  FindChecklistState,
  GpsSnapshot,
  HistoryEntry,
  IntruderSnapshot,
  PinVerifier,
  PingBackSettings,
  RecoveryCard,
  TrustedContact,
} from '../types';

const SETTINGS_KEY = 'pingback_settings_v1';
const HISTORY_KEY = 'pingback_history_v1';
const RECOVERY_KEY = 'pingback_recovery_card_v1';
const GPS_KEY = 'pingback_gps_snapshot_v1';
const PIN_KEY = 'pingback_pin_verifier_v1';
const DURESS_PIN_KEY = 'pingback_duress_pin_verifier_v1';
const DEVICE_IDENTITY_KEY = 'pingback_device_identity_v1';
const CHECKLIST_KEY = 'pingback_find_checklist_v1';
const MAX_HISTORY = 50;

const DB_NAME = 'pingback_audio_db';
const DB_VERSION = 3;
const STORE_NAME = 'custom_tones';
const INTRUDER_STORE = 'intruder_snapshots';
const EVIDENCE_STORE = 'evidence_clips';
const CUSTOM_TONE_KEY = 'default_ringtone';
const MAX_INTRUDER_SNAPSHOTS = 15;
const MAX_EVIDENCE_CLIPS = 10;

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

    const clamp = (val: unknown, min: number, max: number, fallback: number): number =>
      typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.min(max, Math.round(val))) : fallback;

    const validCounts = new Set([1, 2, 3]);
    const validWindows = new Set([1000, 1500, 2000]);
    const validAutoStops = new Set([0, 15, 30, 60]);

    const validContacts: TrustedContact[] = Array.isArray(parsed.trustedContacts)
      ? parsed.trustedContacts
          .filter(
            (c): c is TrustedContact =>
              Boolean(c) &&
              typeof c.id === 'string' &&
              typeof c.name === 'string' &&
              typeof c.phone === 'string' &&
              c.phone.trim().length > 0
          )
          .slice(0, 5)
          .map((c) => ({
            id: c.id,
            name: c.name.trim().slice(0, 48),
            phone: c.phone.trim().slice(0, 24),
            relation: typeof c.relation === 'string' ? c.relation.trim().slice(0, 24) : '',
          }))
      : parsed.emergencyContact
        ? [
            {
              id: 'primary',
              name: 'Primary Contact',
              phone: String(parsed.emergencyContact).trim().slice(0, 24),
              relation: 'Emergency',
            },
          ]
        : [];

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      clapSensitivity: clamp(parsed.clapSensitivity, 1, 100, DEFAULT_SETTINGS.clapSensitivity),
      motionSensitivity: clamp(parsed.motionSensitivity, 1, 100, DEFAULT_SETTINGS.motionSensitivity),
      collisionSensitivity: clamp(
        parsed.collisionSensitivity,
        1,
        100,
        DEFAULT_SETTINGS.collisionSensitivity
      ),
      volume: clamp(parsed.volume, 10, 100, DEFAULT_SETTINGS.volume),
      clapCount: validCounts.has(Number(parsed.clapCount))
        ? (Number(parsed.clapCount) as 1 | 2 | 3)
        : DEFAULT_SETTINGS.clapCount,
      clapWindowMs: validWindows.has(Number(parsed.clapWindowMs))
        ? (Number(parsed.clapWindowMs) as 1000 | 1500 | 2000)
        : DEFAULT_SETTINGS.clapWindowMs,
      autoStopSeconds: validAutoStops.has(Number(parsed.autoStopSeconds))
        ? (Number(parsed.autoStopSeconds) as 0 | 15 | 30 | 60)
        : DEFAULT_SETTINGS.autoStopSeconds,
      trustedContacts: validContacts,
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

export function loadDuressPinVerifier(): PinVerifier | null {
  try {
    const raw = window.localStorage.getItem(DURESS_PIN_KEY);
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

export function saveDuressPinVerifier(verifier: PinVerifier): void {
  try {
    window.localStorage.setItem(DURESS_PIN_KEY, JSON.stringify(verifier));
  } catch {
    // Ignore storage failures
  }
}

export function clearDuressPinVerifier(): void {
  try {
    window.localStorage.removeItem(DURESS_PIN_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function loadDeviceIdentity(): DeviceIdentity {
  try {
    const raw = window.localStorage.getItem(DEVICE_IDENTITY_KEY);
    if (!raw) return DEFAULT_DEVICE_IDENTITY;
    const parsed = JSON.parse(raw) as Partial<DeviceIdentity>;
    return {
      deviceModel: typeof parsed.deviceModel === 'string' ? parsed.deviceModel.slice(0, 80) : '',
      imei1: typeof parsed.imei1 === 'string' ? parsed.imei1.replace(/\D/g, '').slice(0, 15) : '',
      imei2: typeof parsed.imei2 === 'string' ? parsed.imei2.replace(/\D/g, '').slice(0, 15) : '',
      serialNumber: typeof parsed.serialNumber === 'string' ? parsed.serialNumber.slice(0, 40) : '',
      carrierNote: typeof parsed.carrierNote === 'string' ? parsed.carrierNote.slice(0, 80) : '',
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return DEFAULT_DEVICE_IDENTITY;
  }
}

export function saveDeviceIdentity(identity: DeviceIdentity): void {
  try {
    window.localStorage.setItem(DEVICE_IDENTITY_KEY, JSON.stringify(identity));
  } catch {
    // Ignore storage failures
  }
}

export function clearDeviceIdentity(): void {
  try {
    window.localStorage.removeItem(DEVICE_IDENTITY_KEY);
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
      otpHiddenOnLock: Boolean(parsed.otpHiddenOnLock),
      simPinEnabled: Boolean(parsed.simPinEnabled),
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

let cachedAudioDbPromise: Promise<IDBDatabase> | null = null;

function openAudioDB(): Promise<IDBDatabase> {
  if (cachedAudioDbPromise) {
    return cachedAudioDbPromise;
  }
  cachedAudioDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedAudioDbPromise = null;
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(INTRUDER_STORE)) {
        db.createObjectStore(INTRUDER_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(EVIDENCE_STORE)) {
        db.createObjectStore(EVIDENCE_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        cachedAudioDbPromise = null;
      };
      db.onversionchange = () => {
        db.close();
        cachedAudioDbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      cachedAudioDbPromise = null;
      reject(request.error ?? new Error('Failed to open audio store'));
    };
  });
  return cachedAudioDbPromise;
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

export async function saveIntruderSnapshot(snapshot: IntruderSnapshot): Promise<void> {
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(INTRUDER_STORE, 'readwrite');
      tx.objectStore(INTRUDER_STORE).put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save snapshot'));
    });
    // Trim older snapshots to protect local device storage
    const all = await loadIntruderSnapshots();
    if (all.length > MAX_INTRUDER_SNAPSHOTS) {
      const toDelete = all.slice(MAX_INTRUDER_SNAPSHOTS);
      const tx = db.transaction(INTRUDER_STORE, 'readwrite');
      const store = tx.objectStore(INTRUDER_STORE);
      for (const item of toDelete) {
        store.delete(item.id);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

export async function loadIntruderSnapshots(): Promise<IntruderSnapshot[]> {
  try {
    const db = await openAudioDB();
    return new Promise((resolve) => {
      const tx = db.transaction(INTRUDER_STORE, 'readonly');
      const req = tx.objectStore(INTRUDER_STORE).getAll();
      req.onsuccess = () => {
        const list = (Array.isArray(req.result) ? req.result : []) as IntruderSnapshot[];
        list.sort((a, b) => b.timestamp - a.timestamp);
        resolve(list.slice(0, MAX_INTRUDER_SNAPSHOTS));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function deleteIntruderSnapshot(id: string): Promise<void> {
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(INTRUDER_STORE, 'readwrite');
      tx.objectStore(INTRUDER_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function clearIntruderSnapshots(): Promise<void> {
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(INTRUDER_STORE, 'readwrite');
      tx.objectStore(INTRUDER_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function saveEvidenceClip(clip: AudioEvidenceClip): Promise<void> {
  try {
    const db = await openAudioDB();
    const data = await clip.blob.arrayBuffer();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(EVIDENCE_STORE, 'readwrite');
      tx.objectStore(EVIDENCE_STORE).put({
        id: clip.id,
        reason: clip.reason,
        timestamp: clip.timestamp,
        durationSec: clip.durationSec,
        mimeType: clip.mimeType,
        data,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save audio clip'));
    });
    const all = await loadEvidenceClips();
    if (all.length > MAX_EVIDENCE_CLIPS) {
      const toDelete = all.slice(MAX_EVIDENCE_CLIPS);
      const tx = db.transaction(EVIDENCE_STORE, 'readwrite');
      const store = tx.objectStore(EVIDENCE_STORE);
      for (const item of toDelete) {
        store.delete(item.id);
      }
    }
  } catch {
    // Ignore storage failures
  }
}

export async function loadEvidenceClips(): Promise<AudioEvidenceClip[]> {
  try {
    const db = await openAudioDB();
    return new Promise((resolve) => {
      const tx = db.transaction(EVIDENCE_STORE, 'readonly');
      const req = tx.objectStore(EVIDENCE_STORE).getAll();
      req.onsuccess = () => {
        const raw = Array.isArray(req.result) ? req.result : [];
        const clips: AudioEvidenceClip[] = raw
          .filter((r) => r && typeof r.id === 'string' && r.data instanceof ArrayBuffer)
          .map((r) => {
            const mimeType = typeof r.mimeType === 'string' ? r.mimeType : 'audio/webm';
            return {
              id: r.id,
              reason: typeof r.reason === 'string' ? r.reason : 'Emergency audio clip',
              timestamp: typeof r.timestamp === 'number' ? r.timestamp : Date.now(),
              durationSec: typeof r.durationSec === 'number' ? r.durationSec : 1,
              mimeType,
              blob: new Blob([r.data], { type: mimeType }),
            };
          });
        clips.sort((a, b) => b.timestamp - a.timestamp);
        resolve(clips.slice(0, MAX_EVIDENCE_CLIPS));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function deleteEvidenceClip(id: string): Promise<void> {
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(EVIDENCE_STORE, 'readwrite');
      tx.objectStore(EVIDENCE_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function clearEvidenceClips(): Promise<void> {
  try {
    const db = await openAudioDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(EVIDENCE_STORE, 'readwrite');
      tx.objectStore(EVIDENCE_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function wipeAllLocalData(): Promise<void> {
  try {
    window.localStorage.removeItem(SETTINGS_KEY);
    window.localStorage.removeItem(HISTORY_KEY);
    window.localStorage.removeItem(RECOVERY_KEY);
    window.localStorage.removeItem(GPS_KEY);
    window.localStorage.removeItem(PIN_KEY);
    window.localStorage.removeItem(DURESS_PIN_KEY);
    window.localStorage.removeItem(DEVICE_IDENTITY_KEY);
    window.localStorage.removeItem(CHECKLIST_KEY);
  } catch {
    // Ignore storage failures
  }
  await deleteCustomToneFile();
  await clearIntruderSnapshots();
  await clearEvidenceClips();
}
