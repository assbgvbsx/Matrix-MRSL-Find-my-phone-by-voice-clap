import { IntruderSnapshot } from '../types';

export interface BatteryManagerLike extends EventTarget {
  charging: boolean;
  level: number; // 0..1
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

export function isMotionSupported(): boolean {
  return typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
}

export async function requestMotionPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const DME = window.DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (DME && typeof DME.requestPermission === 'function') {
    try {
      const res = await DME.requestPermission();
      return res === 'granted';
    } catch {
      return false;
    }
  }
  return true;
}

export function isBatteryApiSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof (navigator as unknown as { getBattery?: unknown }).getBattery === 'function'
  );
}

export async function getBatteryManager(): Promise<BatteryManagerLike | null> {
  if (!isBatteryApiSupported()) return null;
  try {
    const nav = navigator as unknown as { getBattery: () => Promise<BatteryManagerLike> };
    return await nav.getBattery();
  } catch {
    return null;
  }
}

/**
 * Captures a single local-only front-camera intruder photo and immediately releases the camera.
 * Nothing is ever uploaded off the device.
 */
export async function captureIntruderSelfie(reason: string): Promise<IntruderSnapshot | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return null;
  }
  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'user' }, width: { ideal: 480 }, height: { ideal: 640 } },
      audio: false,
    });

    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;

    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 1500);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
    });

    await video.play();
    // Wait briefly so auto-exposure settles on front camera
    await new Promise((r) => window.setTimeout(r, 450));

    const w = Math.max(160, Math.min(480, video.videoWidth || 360));
    const h = Math.max(160, Math.min(640, video.videoHeight || 480));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, w, h);
    video.pause();
    video.srcObject = null;

    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    return {
      id: `intruder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      reason,
      timestamp: Date.now(),
      dataUrl,
    };
  } catch {
    return null;
  } finally {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
  }
}
