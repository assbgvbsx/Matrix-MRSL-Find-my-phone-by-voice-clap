import {
  AlertMode,
  FlashCadenceId,
  TonePresetId,
  VIBRATION_PRESETS,
  VibrationPatternId,
} from '../types';
import { loadCustomToneBlob } from './storage';
import {
  isNativeAndroidApp,
  stopNativeVibration,
  vibrateNativePattern,
} from './nativeBridge';

type MediaTrackWithTorch = MediaStreamTrack & {
  getCapabilities?: () => MediaTrackCapabilities & { torch?: boolean };
  applyConstraints: (constraints: MediaTrackConstraints & { advanced?: Array<Record<string, boolean>> }) => Promise<void>;
};

export interface AlertCapabilities {
  vibrationSupported: boolean;
  cameraSupported: boolean;
  wakeLockSupported: boolean;
  speechSupported: boolean;
}

export function detectCapabilities(): AlertCapabilities {
  const hasNav = typeof navigator !== 'undefined';
  const hasWin = typeof window !== 'undefined';
  const SpeechCtor = hasWin
    ? (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    : undefined;

  return {
    vibrationSupported: isNativeAndroidApp() || (hasNav && typeof navigator.vibrate === 'function'),
    cameraSupported: hasNav && Boolean(navigator.mediaDevices?.getUserMedia),
    wakeLockSupported: hasNav && 'wakeLock' in navigator,
    speechSupported: Boolean(SpeechCtor),
  };
}

export interface AlertStartOptions {
  tonePreset: TonePresetId;
  alertMode: AlertMode;
  volume: number; // 0-100
  vibrationEnabled: boolean;
  vibrationPattern: VibrationPatternId;
  cameraTorchEnabled: boolean;
  flashCadence: FlashCadenceId;
  onTorchStatus?: (status: 'active' | 'unsupported' | 'denied' | 'off') => void;
  onFlashTick?: (isOn: boolean) => void;
}

class AlertEngine {
  private audioCtx: AudioContext | null = null;
  private toneInterval: number | null = null;
  private vibrationInterval: number | null = null;
  private flashInterval: number | null = null;
  private flashSubTimeout: number | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private customObjectUrl: string | null = null;
  private torchStream: MediaStream | null = null;
  private torchTrack: MediaTrackWithTorch | null = null;
  private isPlayingPreview = false;
  private previewToneTimer: number | null = null;
  private testFlashTimer: number | null = null;
  private alertSessionId = 0;
  private previewSessionId = 0;

  private ensureAudioContext(): AudioContext {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  public unlockAudio(): void {
    try {
      this.ensureAudioContext();
    } catch {
      // Ignore if audio context cannot open yet
    }
  }

  public playToneBurst(preset: TonePresetId, volume: number): void {
    if (preset === 'custom') {
      void this.startCustomAudio(volume, false);
      return;
    }

    const ctx = this.ensureAudioContext();
    const gainLevel = Math.max(0.02, Math.min(1, volume / 100));
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(gainLevel, now);
    master.connect(ctx.destination);

    switch (preset) {
      case 'classic-ring': {
        // Traditional dual-tone phone ring (440Hz + 480Hz modulated rapidly like a physical bell)
        for (let burst = 0; burst < 2; burst++) {
          const start = now + burst * 0.65;
          const dur = 0.52;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          const env = ctx.createGain();

          osc1.type = 'triangle';
          osc2.type = 'sine';
          osc1.frequency.setValueAtTime(880, start);
          osc2.frequency.setValueAtTime(1180, start);

          lfo.frequency.setValueAtTime(20, start);
          lfoGain.gain.setValueAtTime(0.32, start);

          env.gain.setValueAtTime(0.001, start);
          env.gain.linearRampToValueAtTime(0.55, start + 0.02);
          env.gain.setValueAtTime(0.55, start + dur - 0.03);
          env.gain.exponentialRampToValueAtTime(0.001, start + dur);

          lfo.connect(lfoGain);
          lfoGain.connect(env.gain);
          osc1.connect(env);
          osc2.connect(env);
          env.connect(master);

          osc1.start(start);
          osc2.start(start);
          lfo.start(start);
          osc1.stop(start + dur + 0.02);
          osc2.stop(start + dur + 0.02);
          lfo.stop(start + dur + 0.02);
        }
        break;
      }

      case 'marimba': {
        // Crisp ascending smartphone marimba motif
        const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
        const offsets = [0, 0.14, 0.28, 0.42, 0.62, 0.76];
        notes.forEach((freq, i) => {
          const t = now + offsets[i];
          const osc = ctx.createOscillator();
          const overtone = ctx.createOscillator();
          const env = ctx.createGain();

          osc.type = 'sine';
          overtone.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          overtone.frequency.setValueAtTime(freq * 2, t);

          const overGain = ctx.createGain();
          overGain.gain.setValueAtTime(0.18, t);

          env.gain.setValueAtTime(0.001, t);
          env.gain.linearRampToValueAtTime(0.65, t + 0.012);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

          osc.connect(env);
          overtone.connect(overGain);
          overGain.connect(env);
          env.connect(master);

          osc.start(t);
          overtone.start(t);
          osc.stop(t + 0.36);
          overtone.stop(t + 0.36);
        });
        break;
      }

      case 'alert-siren': {
        // High-visibility sweeping finder tone
        for (let i = 0; i < 2; i++) {
          const t = now + i * 0.62;
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sawtooth';

          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(2400, t);

          osc.frequency.setValueAtTime(660, t);
          osc.frequency.linearRampToValueAtTime(1320, t + 0.28);
          osc.frequency.linearRampToValueAtTime(660, t + 0.56);

          env.gain.setValueAtTime(0.001, t);
          env.gain.linearRampToValueAtTime(0.38, t + 0.03);
          env.gain.setValueAtTime(0.38, t + 0.52);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.58);

          osc.connect(filter);
          filter.connect(env);
          env.connect(master);

          osc.start(t);
          osc.stop(t + 0.6);
        }
        break;
      }

      case 'double-ping': {
        // Clean two-note notification tone
        const freqs = [1174.66, 1567.98];
        freqs.forEach((freq, i) => {
          const t = now + i * 0.16;
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);

          env.gain.setValueAtTime(0.001, t);
          env.gain.linearRampToValueAtTime(0.7, t + 0.008);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.55);

          osc.connect(env);
          env.connect(master);
          osc.start(t);
          osc.stop(t + 0.58);
        });
        break;
      }

      case 'sonar-beacon': {
        // Penetrating beacon ping
        const osc = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'sine';
        sub.type = 'sine';
        osc.frequency.setValueAtTime(1380, now);
        osc.frequency.exponentialRampToValueAtTime(1260, now + 0.9);
        sub.frequency.setValueAtTime(690, now);

        const subGain = ctx.createGain();
        subGain.gain.setValueAtTime(0.35, now);

        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(0.75, now + 0.015);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

        osc.connect(env);
        sub.connect(subGain);
        subGain.connect(env);
        env.connect(master);

        osc.start(now);
        sub.start(now);
        osc.stop(now + 1.0);
        sub.stop(now + 1.0);
        break;
      }
    }
  }

  private async startCustomAudio(
    volume: number,
    loop: boolean,
    isStale?: () => boolean
  ): Promise<boolean> {
    this.stopCustomAudio();
    const record = await loadCustomToneBlob();
    if (!record || isStale?.()) return false;

    const url = URL.createObjectURL(record.blob);
    this.customObjectUrl = url;
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, volume / 100));
    audio.loop = loop;
    this.customAudioEl = audio;
    try {
      await audio.play();
      if (isStale?.()) {
        this.stopCustomAudio();
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  private stopCustomAudio(): void {
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.currentTime = 0;
      this.customAudioEl = null;
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
  }

  public previewTone(preset: TonePresetId, volume: number): void {
    this.stopPreview();
    const session = ++this.previewSessionId;
    this.isPlayingPreview = true;
    if (preset === 'custom') {
      void this.startCustomAudio(volume, false, () => session !== this.previewSessionId).then((ok) => {
        if (!ok && session === this.previewSessionId) this.playToneBurst('classic-ring', volume);
      });
      this.previewToneTimer = window.setTimeout(() => this.stopPreview(), 4000);
    } else {
      this.playToneBurst(preset, volume);
      this.previewToneTimer = window.setTimeout(() => this.stopPreview(), 1800);
    }
  }

  public stopPreview(): void {
    this.previewSessionId += 1;
    if (this.previewToneTimer !== null) {
      window.clearTimeout(this.previewToneTimer);
      this.previewToneTimer = null;
    }
    if (this.isPlayingPreview) {
      this.stopCustomAudio();
      this.isPlayingPreview = false;
    }
  }

  public async testVibration(patternId: VibrationPatternId): Promise<'native' | 'browser' | 'unsupported'> {
    if (isNativeAndroidApp()) {
      const ok = await vibrateNativePattern(patternId, false);
      if (ok) return 'native';
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const preset = VIBRATION_PRESETS.find((p) => p.id === patternId) ?? VIBRATION_PRESETS[0];
      try {
        const started = navigator.vibrate(preset.pattern);
        if (started) return 'browser';
      } catch {
        // Ignore and return unsupported
      }
    }
    return 'unsupported';
  }

  private async acquireTorch(): Promise<'active' | 'unsupported' | 'denied'> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    try {
      if (!this.torchStream) {
        this.torchStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      }
      const track = this.torchStream.getVideoTracks()[0] as MediaTrackWithTorch | undefined;
      if (!track) return 'unsupported';
      this.torchTrack = track;

      const caps = track.getCapabilities?.();
      if (caps && 'torch' in caps && !caps.torch) {
        this.releaseTorch();
        return 'unsupported';
      }
      await track.applyConstraints({ advanced: [{ torch: true }] });
      return 'active';
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      this.releaseTorch();
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return 'denied';
      }
      return 'unsupported';
    }
  }

  private setTorchState(on: boolean): void {
    if (!this.torchTrack) return;
    try {
      void this.torchTrack.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {});
    } catch {
      // Ignore constraint errors on unsupported tracks
    }
  }

  private releaseTorch(): void {
    if (this.torchTrack) {
      try {
        void this.torchTrack.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
      } catch {
        // Ignore
      }
      this.torchTrack = null;
    }
    if (this.torchStream) {
      this.torchStream.getTracks().forEach((t) => t.stop());
      this.torchStream = null;
    }
  }

  public async testFlash(cadence: FlashCadenceId, durationMs = 2400, onTick?: (isOn: boolean) => void): Promise<'active' | 'unsupported' | 'denied'> {
    if (this.testFlashTimer !== null) {
      window.clearTimeout(this.testFlashTimer);
      this.testFlashTimer = null;
    }
    this.stopFlashLoop();
    const torchStatus = await this.acquireTorch();
    this.startFlashLoop(cadence, torchStatus === 'active', onTick);
    this.testFlashTimer = window.setTimeout(() => {
      this.stopFlashLoop();
      this.releaseTorch();
      onTick?.(false);
      this.testFlashTimer = null;
    }, durationMs);
    return torchStatus;
  }

  private startFlashLoop(cadence: FlashCadenceId, hasHardwareTorch: boolean, onTick?: (isOn: boolean) => void): void {
    let phase = true;
    const apply = (on: boolean) => {
      if (hasHardwareTorch) this.setTorchState(on);
      onTick?.(on);
    };

    if (cadence === 'steady') {
      apply(true);
      return;
    }

    if (cadence === 'strobe') {
      apply(true);
      this.flashInterval = window.setInterval(() => {
        phase = !phase;
        apply(phase);
      }, 210);
      return;
    }

    if (cadence === 'sos') {
      const durations = [
        180, 140, 180, 140, 180, 320,
        500, 160, 500, 160, 500, 320,
        180, 140, 180, 140, 180, 780,
      ];
      let idx = 0;
      const step = () => {
        apply(idx % 2 === 0);
        const delay = durations[idx];
        idx = (idx + 1) % durations.length;
        this.flashSubTimeout = window.setTimeout(step, delay);
      };
      step();
      return;
    }

    // Double blink cadence
    const runDouble = () => {
      apply(true);
      this.flashSubTimeout = window.setTimeout(() => {
        apply(false);
        this.flashSubTimeout = window.setTimeout(() => {
          apply(true);
          this.flashSubTimeout = window.setTimeout(() => {
            apply(false);
          }, 130);
        }, 120);
      }, 130);
    };
    runDouble();
    this.flashInterval = window.setInterval(runDouble, 1100);
  }

  private stopFlashLoop(): void {
    if (this.flashInterval !== null) {
      window.clearInterval(this.flashInterval);
      this.flashInterval = null;
    }
    if (this.flashSubTimeout !== null) {
      window.clearTimeout(this.flashSubTimeout);
      this.flashSubTimeout = null;
    }
  }

  public async startAlert(options: AlertStartOptions): Promise<void> {
    this.stopAlert();
    const session = ++this.alertSessionId;

    // 1. Audio ringtone or notification tone
    if (options.tonePreset === 'custom') {
      const ok = await this.startCustomAudio(
        options.volume,
        options.alertMode === 'ringtone',
        () => session !== this.alertSessionId
      );
      if (session !== this.alertSessionId) {
        this.stopCustomAudio();
        return;
      }
      if (!ok) {
        this.playToneBurst('classic-ring', options.volume);
        const cadence = options.alertMode === 'ringtone' ? 1900 : 2800;
        this.toneInterval = window.setInterval(() => {
          this.playToneBurst('classic-ring', options.volume);
        }, cadence);
      } else if (options.alertMode === 'notification') {
        this.toneInterval = window.setInterval(() => {
          if (this.customAudioEl) {
            this.customAudioEl.currentTime = 0;
            void this.customAudioEl.play().catch(() => {});
          }
        }, 4200);
      }
    } else {
      const burstPeriod =
        options.alertMode === 'ringtone'
          ? options.tonePreset === 'double-ping'
            ? 1500
            : options.tonePreset === 'sonar-beacon'
              ? 1600
              : 1900
          : 3400;

      this.playToneBurst(options.tonePreset, options.volume);
      this.toneInterval = window.setInterval(() => {
        this.playToneBurst(options.tonePreset, options.volume);
      }, burstPeriod);
    }

    // 2. Vibration — prefer native Android USAGE_ALARM vibrator so it works on Realme/Samsung/Xiaomi
    //    even when triggered asynchronously without a tap or in Silent mode.
    if (options.vibrationEnabled) {
      let nativeOk = false;
      if (isNativeAndroidApp()) {
        nativeOk = await vibrateNativePattern(options.vibrationPattern, true);
      }
      if (session !== this.alertSessionId) {
        void stopNativeVibration();
        return;
      }
      if (!nativeOk && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        const preset = VIBRATION_PRESETS.find((p) => p.id === options.vibrationPattern) ?? VIBRATION_PRESETS[0];
        const safeBuzz = () => {
          try {
            navigator.vibrate(preset.pattern);
          } catch {
            // Ignore vibration API errors on older browsers
          }
        };
        safeBuzz();
        this.vibrationInterval = window.setInterval(safeBuzz, preset.cycleMs);
      }
    }

    // 3. Hardware LED torch + screen strobe ticks
    let torchStatus: 'active' | 'unsupported' | 'denied' | 'off' = 'off';
    if (options.cameraTorchEnabled) {
      torchStatus = await this.acquireTorch();
      if (session !== this.alertSessionId) {
        this.releaseTorch();
        return;
      }
    }
    options.onTorchStatus?.(torchStatus);
    this.startFlashLoop(options.flashCadence, torchStatus === 'active', options.onFlashTick);
  }

  public stopAlert(): void {
    this.alertSessionId += 1;
    this.stopPreview();
    if (this.testFlashTimer !== null) {
      window.clearTimeout(this.testFlashTimer);
      this.testFlashTimer = null;
    }
    if (this.toneInterval !== null) {
      window.clearInterval(this.toneInterval);
      this.toneInterval = null;
    }
    this.stopCustomAudio();

    if (this.vibrationInterval !== null) {
      window.clearInterval(this.vibrationInterval);
      this.vibrationInterval = null;
    }
    void stopNativeVibration();
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore
      }
    }

    this.stopFlashLoop();
    this.releaseTorch();
  }
}

export const alertEngine = new AlertEngine();
