import { VoicePhrase } from '../types';

interface SpeechRecognitionResultAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultAlternative;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findMatchingPhrase(transcript: string, phrases: VoicePhrase[]): VoicePhrase | null {
  const normalized = transcript.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized) return null;

  for (const item of phrases) {
    if (!item.enabled) continue;
    const candidates = [item.phrase, ...item.aliases]
      .map((c) => c.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    for (const candidate of candidates) {
      const regex = new RegExp(`(?:^|\\s)${escapeRegex(candidate)}(?:$|\\s)`);
      if (regex.test(normalized)) {
        return item;
      }
    }
  }
  return null;
}

export interface VoiceDetectorCallbacks {
  onTranscript: (text: string, isFinal: boolean) => void;
  onMatch: (phrase: VoicePhrase, transcript: string) => void;
  onStatusChange?: (status: 'listening' | 'paused' | 'unsupported' | 'error', message?: string) => void;
}

export class VoiceDetector {
  private recognition: SpeechRecognitionLike | null = null;
  private running = false;
  private muted = false;
  private restartTimer: number | null = null;
  private retryBackoffMs = 350;
  private lastMatchAt = 0;

  private phrases: VoicePhrase[];
  private language: string;
  private callbacks: VoiceDetectorCallbacks;

  constructor(phrases: VoicePhrase[], language: string, callbacks: VoiceDetectorCallbacks) {
    this.phrases = phrases;
    this.language = language;
    this.callbacks = callbacks;
  }

  public updatePhrases(phrases: VoicePhrase[]): void {
    this.phrases = phrases;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public start(): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.callbacks.onStatusChange?.('unsupported', 'Voice recognition is not supported in this browser. Clap detection still works.');
      return false;
    }

    if (this.running) return true;
    this.running = true;
    this.spawn();
    return true;
  }

  private spawn(): void {
    if (!this.running) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    this.clearRestartTimer();

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      rec.lang = this.language || 'en-US';

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        this.retryBackoffMs = 350;
        if (this.muted) return;
        const startIdx = event.resultIndex ?? 0;
        let displayText = '';
        let anyFinal = false;

        for (let i = startIdx; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) anyFinal = true;
          const topTranscript = result[0]?.transcript ?? '';
          if (topTranscript) {
            displayText = displayText ? `${displayText} ${topTranscript}` : topTranscript;
          }

          // Check all recognition alternatives for faster wake-word accuracy
          for (let alt = 0; alt < result.length; alt++) {
            const candidate = result[alt]?.transcript ?? '';
            if (!candidate) continue;
            const match = findMatchingPhrase(candidate, this.phrases);
            const now = Date.now();
            if (match && now - this.lastMatchAt > 2500) {
              this.lastMatchAt = now;
              this.callbacks.onTranscript(candidate.trim(), true);
              this.callbacks.onMatch(match, candidate.trim());
              return;
            }
          }
        }

        if (displayText.trim()) {
          this.callbacks.onTranscript(displayText.trim(), anyFinal);
        }
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const code = event.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          this.running = false;
          this.callbacks.onStatusChange?.('error', 'Microphone permission is blocked for voice triggers.');
          return;
        }
        if (code === 'no-speech' || code === 'aborted') {
          return; // Normal silence cycle; onend restarts automatically
        }
        if (code === 'network') {
          this.retryBackoffMs = Math.min(6000, this.retryBackoffMs * 2);
          this.callbacks.onStatusChange?.('paused', 'Network unavailable for speech recognition. Clap detection remains active.');
          return;
        }
        this.retryBackoffMs = Math.min(4000, Math.round(this.retryBackoffMs * 1.5));
        this.callbacks.onStatusChange?.('paused', 'Voice recognition paused briefly and will reconnect.');
      };

      rec.onend = () => {
        this.recognition = null;
        if (this.running) {
          const delay = this.retryBackoffMs;
          this.restartTimer = window.setTimeout(() => {
            if (this.running) this.spawn();
          }, delay);
        }
      };

      this.recognition = rec;
      rec.start();
      this.callbacks.onStatusChange?.('listening');
    } catch {
      const delay = Math.min(4000, Math.max(900, this.retryBackoffMs));
      this.retryBackoffMs = Math.min(4000, Math.round(delay * 1.5));
      this.restartTimer = window.setTimeout(() => {
        if (this.running) this.spawn();
      }, delay);
    }
  }

  private clearRestartTimer(): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  public stop(): void {
    this.running = false;
    this.clearRestartTimer();
    if (this.recognition) {
      try {
        this.recognition.onresult = null;
        this.recognition.onerror = null;
        this.recognition.onend = null;
        this.recognition.abort();
      } catch {
        // Ignore
      }
      this.recognition = null;
    }
  }
}
