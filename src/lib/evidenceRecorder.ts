import { AudioEvidenceClip } from '../types';

export function isAudioRecorderSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

/**
 * Records a short emergency audio evidence clip strictly on-device.
 * Never uploads audio anywhere; returns an AudioEvidenceClip ready for IndexedDB storage.
 */
export function recordLocalAudioClip(
  durationMs: number,
  reason: string
): { promise: Promise<AudioEvidenceClip | null>; stopEarly: () => void } {
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let stopTimer: number | null = null;
  let settled = false;
  let cancelled = false;

  const stopEarly = () => {
    cancelled = true;
    if (stopTimer !== null) {
      window.clearTimeout(stopTimer);
      stopTimer = null;
    }
    if (recorder && recorder.state === 'recording') {
      try {
        recorder.stop();
      } catch {
        // Ignore
      }
    }
  };

  const cleanup = () => {
    if (stopTimer !== null) {
      window.clearTimeout(stopTimer);
      stopTimer = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
  };

  const promise = new Promise<AudioEvidenceClip | null>((resolve) => {
    if (!isAudioRecorderSupported()) {
      resolve(null);
      return;
    }

    const startedAt = Date.now();
    navigator.mediaDevices
      .getUserMedia({ audio: true, video: false })
      .then((mediaStream) => {
        if (cancelled || settled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          if (!settled) {
            settled = true;
            resolve(null);
          }
          return;
        }
        stream = mediaStream;
        const preferredMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => {
          try {
            return MediaRecorder.isTypeSupported(m);
          } catch {
            return false;
          }
        });
        recorder = preferredMime
          ? new MediaRecorder(mediaStream, { mimeType: preferredMime })
          : new MediaRecorder(mediaStream);

        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onerror = () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(null);
        };
        recorder.onstop = () => {
          if (settled) return;
          settled = true;
          const mimeType = recorder?.mimeType || preferredMime || 'audio/webm';
          cleanup();
          if (chunks.length === 0) {
            resolve(null);
            return;
          }
          const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          resolve({
            id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            reason,
            timestamp: startedAt,
            durationSec,
            mimeType,
            blob: new Blob(chunks, { type: mimeType }),
          });
        };

        recorder.start();
        stopTimer = window.setTimeout(() => {
          stopEarly();
        }, Math.max(2000, Math.min(30000, durationMs)));
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          cleanup();
          resolve(null);
        }
      });
  });

  return { promise, stopEarly };
}
