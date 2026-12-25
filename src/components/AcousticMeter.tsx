import React, { useEffect, useRef } from 'react';
import { AcousticMetrics, sensitivityToThreshold } from '../lib/clapDetector';

interface AcousticMeterProps {
  isArmed: boolean;
  metrics: AcousticMetrics | null;
  sensitivity: number;
  darkMode: boolean;
  height?: number;
}

export const AcousticMeter: React.FC<AcousticMeterProps> = ({
  isArmed,
  metrics,
  sensitivity,
  darkMode,
  height = 136,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const metricsRef = useRef<AcousticMetrics | null>(metrics);
  const armedRef = useRef(isArmed);
  const sensRef = useRef(sensitivity);
  const darkRef = useRef(darkMode);

  metricsRef.current = metrics;
  armedRef.current = isArmed;
  sensRef.current = sensitivity;
  darkRef.current = darkMode;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const barCount = 36;
    const smoothed = new Float32Array(barCount);
    let rafId = 0;

    const drawFrame = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(200, Math.floor(rect.width));
      const h = Math.max(80, Math.floor(rect.height));

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const isDark = darkRef.current;
      const armed = armedRef.current;
      const m = metricsRef.current;
      const threshold = sensitivityToThreshold(sensRef.current);

      const gridColor = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(17,19,24,0.06)';
      const idleBarColor = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(17,19,24,0.12)';
      const activeBarColor = isDark ? '#F3F4F6' : '#111318';
      const spikeBarColor = '#E54823';
      const thresholdColor = '#E54823';

      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      for (const ratio of [0.25, 0.5, 0.75]) {
        const y = Math.round(h * ratio) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const gap = 4;
      const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);

      for (let i = 0; i < barCount; i++) {
        let target = 0.05;
        if (armed && m && m.spectrum.length > 0) {
          const binIdx = Math.min(m.spectrum.length - 1, Math.floor((i / barCount) * m.spectrum.length));
          const freqVal = m.spectrum[binIdx] / 255;
          const centerWeight = 1 - Math.abs(i / (barCount - 1) - 0.5) * 1.1;
          target = Math.min(1, Math.max(0.05, freqVal * 0.85 + m.peak * 0.4 * Math.max(0, centerWeight)));
          smoothed[i] = smoothed[i] + (target - smoothed[i]) * 0.38;
        } else {
          smoothed[i] = 0.06 + Math.sin(i * 0.45) * 0.015;
        }

        const barH = Math.max(4, smoothed[i] * (h - 14));
        const x = i * (barW + gap);
        const y = h - barH;
        const isAboveThreshold = armed && smoothed[i] >= threshold;

        ctx.fillStyle = !armed ? idleBarColor : isAboveThreshold ? spikeBarColor : activeBarColor;
        const r = Math.min(barW / 2, barH / 2, 3);
        ctx.beginPath();
        ctx.moveTo(x, y + barH);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.lineTo(x + barW - r, y);
        ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
        ctx.lineTo(x + barW, y + barH);
        ctx.closePath();
        ctx.fill();
      }

      const threshY = Math.round(h - threshold * (h - 14)) + 0.5;
      ctx.save();
      ctx.strokeStyle = armed ? thresholdColor : isDark ? 'rgba(229,72,35,0.45)' : 'rgba(229,72,35,0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(0, threshY);
      ctx.lineTo(w, threshY);
      ctx.stroke();
      ctx.restore();

      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = thresholdColor;
      ctx.textAlign = 'right';
      ctx.fillText(
        `Clap trigger ${Math.round(threshold * 100)}%`,
        w - 2,
        Math.max(12, threshY - 6)
      );
    };

    // Draw once immediately (saves battery when idle — no continuous rAF loop)
    drawFrame();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => drawFrame());
      ro.observe(canvas);
    }

    if (isArmed) {
      const loop = () => {
        drawFrame();
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [isArmed, sensitivity, darkMode]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className="block w-full rounded-xl"
      aria-label="Live microphone acoustic meter with clap threshold indicator"
    />
  );
};
