import { DEFAULT_SETTINGS, DEFAULT_VOICE_PHRASES, HistoryEntry, PingBackSettings } from '../types';

const SETTINGS_KEY = 'pingback_settings_v1';
const HISTORY_KEY = 'pingback_history_v1';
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
    const mergedPhrases = Array.isArray(parsed.voicePhrases) && parsed.voicePhrases.length > 0
      ? parsed.voicePhrases
      : DEFAULT_VOICE_PHRASES;

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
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
