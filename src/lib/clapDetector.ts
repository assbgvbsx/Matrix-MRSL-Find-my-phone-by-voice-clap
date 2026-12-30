export interface AcousticMetrics {
  rms: number; // 0..1 normalized energy
  peak: number; // 0..1 instantaneous peak
  db: number; // approximate dBFS (-60..0)
  threshold: number; // 0..1 active clap threshold
  ambient: number; // 0..1 smoothed ambient floor
  spectrum: Uint8Array; // frequency bars for visualizer
  clapProgress: number; // claps detected in current window
}

export interface ClapDetectorCallbacks {
  onMetrics: (metrics: AcousticMetrics) => void;
  onClapTick: (count: number, peakLevel: number) => void;
  onClapTrigger: (clapCount: number, peakLevel: number) => void;
  onError?: (message: string) => void;
}

export interface ClapDetectorConfig {
  enabled: boolean;
  sensitivity: number; // 1..100
  requiredClaps: 1 | 2 | 3;
  windowMs: number;
}

/** Maps sensitivity (1..100) to normalized peak threshold (higher sensitivity = lower threshold) */
export function sensitivityToThreshold(sensitivity: number): number {
  const clamped = Math.max(1, Math.min(100, sensitivity));
  // 1 => 0.72 (only very loud claps), 62 => 0.34, 100 => 0.14 (gentle claps)
  return Number((0.72 - (clamped / 100) * 0.58).toFixed(3));
}

export class ClapDetector {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private stream: MediaStream | null = null;
  private rafId: number | null = null;

  private timeData: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));
  private freqData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(0));

  private ambientFloor = 0.04;
  private clapTimestamps: number[] = [];
  private lastClapAt = 0;
  private lastMetricsEmit = 0;
  private muted = false;
  private startToken = 0;

  private config: ClapDetectorConfig;
  private callbacks: ClapDetectorCallbacks;

  constructor(config: ClapDetectorConfig, callbacks: ClapDetectorCallbacks) {
    this.config = config;
    this.callbacks = callbacks;
  }

  public updateConfig(config: ClapDetectorConfig): void {
    this.config = config;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.clapTimestamps = [];
    }
  }

  public resumeIfSuspended(): void {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
  }

  public async start(): Promise<void> {
    if (this.stream) return;
    const token = ++this.startToken;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
      if (token !== this.startToken) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;

      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      this.audioCtx = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (token !== this.startToken) {
        this.stop();
        return;
      }

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.35;
      this.analyser = analyser;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);
      this.source = source;

      this.timeData = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.clapTimestamps = [];
      this.ambientFloor = 0.04;

      const loop = (now: number) => {
        if (!this.analyser) return;
        this.processFrame(now);
        this.rafId = window.requestAnimationFrame(loop);
      };
      this.rafId = window.requestAnimationFrame(loop);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.callbacks.onError?.('Microphone permission was denied. Allow mic access in your browser settings to detect claps and voice commands.');
      } else {
        this.callbacks.onError?.('Could not access microphone on this device.');
      }
      this.stop();
      throw err;
    }
  }

  private processFrame(now: number): void {
    if (!this.analyser || !this.audioCtx) return;

    this.analyser.getFloatTimeDomainData(this.timeData);
    this.analyser.getByteFrequencyData(this.freqData);

    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const abs = Math.abs(this.timeData[i]);
      if (abs > peak) peak = abs;
      sumSq += abs * abs;
    }
    const rms = Math.sqrt(sumSq / this.timeData.length);
    const db = Math.max(-60, Math.min(0, 20 * Math.log10(Math.max(rms, 0.001))));

    // Measure mid-to-high frequency sharpness typical of a hand clap (roughly 1kHz - 5kHz)
    const sampleRate = this.audioCtx.sampleRate || 48000;
    const binHz = sampleRate / this.analyser.fftSize;
    const lowBin = Math.max(1, Math.floor(900 / binHz));
    const highBin = Math.min(this.freqData.length - 1, Math.ceil(5200 / binHz));
    let highEnergySum = 0;
    for (let i = lowBin; i <= highBin; i++) {
      highEnergySum += this.freqData[i];
    }
    const highEnergy = highEnergySum / Math.max(1, highBin - lowBin + 1) / 255;

    const threshold = sensitivityToThreshold(this.config.sensitivity);

    // Track slow ambient floor when sound isn't spiking
    if (rms < threshold * 0.7) {
      this.ambientFloor = this.ambientFloor * 0.96 + rms * 0.04;
    }

    // Expire old claps outside window
    this.clapTimestamps = this.clapTimestamps.filter((t) => now - t <= this.config.windowMs);

    // Detect sharp percussive clap
    if (this.config.enabled && !this.muted && now - this.lastClapAt > 230) {
      const crestFactor = peak / Math.max(0.015, rms);
      const effectiveThreshold = Math.max(threshold, this.ambientFloor * 2.4 + 0.06);
      const isSharpSpike = peak >= effectiveThreshold && crestFactor >= 2.25 && highEnergy >= 0.12;

      if (isSharpSpike) {
        this.lastClapAt = now;
        this.clapTimestamps.push(now);
        const count = this.clapTimestamps.length;
        const peakPct = Math.round(Math.min(100, peak * 100));

        this.callbacks.onClapTick(count, peakPct);

        if (count >= this.config.requiredClaps) {
          this.clapTimestamps = [];
          this.callbacks.onClapTrigger(count, peakPct);
        }
      }
    }

    // Emit UI metrics ~30fps to stay snappy and efficient
    if (now - this.lastMetricsEmit >= 33) {
      this.lastMetricsEmit = now;
      this.callbacks.onMetrics({
        rms,
        peak,
        db,
        threshold,
        ambient: this.ambientFloor,
        spectrum: this.freqData.slice(0, 48),
        clapProgress: this.clapTimestamps.length,
      });
    }
  }

  public stop(): void {
    this.startToken += 1;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {
        // Ignore
      }
      this.source = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
    this.clapTimestamps = [];
  }
}
