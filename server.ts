import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Allowed enum sets matching client types strictly
const VALID_CLAP_COUNTS = new Set([1, 2, 3]);
const VALID_CLAP_WINDOWS = new Set([1000, 1500, 2000]);
const VALID_ALERT_MODES = new Set(['ringtone', 'notification']);
const VALID_TONE_PRESETS = new Set([
  'classic-ring',
  'marimba',
  'alert-siren',
  'double-ping',
  'sonar-beacon',
]);
const VALID_VIBRATION_PATTERNS = new Set(['pulse', 'sos', 'heartbeat', 'buzz']);
const VALID_FLASH_CADENCES = new Set(['strobe', 'double', 'steady', 'sos']);
const VALID_AUTO_STOPS = new Set([0, 15, 30, 60]);

// Lightweight in-memory rate limiter (text-only helper protection)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60_000;

function checkRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'local';
  const now = Date.now();
  if (rateBuckets.size > 250) {
    for (const [bucketKey, bucket] of rateBuckets) {
      if (now > bucket.resetAt) rateBuckets.delete(bucketKey);
    }
  }
  const existing = rateBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    next();
    return;
  }
  if (existing.count >= RATE_LIMIT_MAX) {
    res.status(429).json({
      error: 'Too many requests. Please wait a minute before trying again.',
    });
    return;
  }
  existing.count += 1;
  next();
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractSingleTextField(
  body: unknown,
  allowedKey: string
): { value: string } | { error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Invalid request body. Send a JSON object with text only.' };
  }
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  const disallowed = keys.filter((k) => k !== allowedKey);
  if (disallowed.length > 0) {
    return {
      error: `Only "${allowedKey}" text is accepted. Audio, files, and location data are blocked.`,
    };
  }
  const raw = record[allowedKey];
  if (typeof raw !== 'string') {
    return { error: `Field "${allowedKey}" must be plain text.` };
  }
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 4) {
    return { error: 'Please write a short description (at least 4 characters).' };
  }
  if (trimmed.length > 400) {
    return { error: 'Please keep your description under 400 characters.' };
  }
  return { value: trimmed };
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : String(err);
  const statusFromErr = (err as { status?: number })?.status;

  if (
    statusFromErr === 401 ||
    statusFromErr === 403 ||
    message.includes('API_KEY_INVALID') ||
    message.includes('PERMISSION_DENIED')
  ) {
    return {
      status: 403,
      message: 'Gemini API key is unavailable or invalid. Check Settings > Secrets.',
    };
  }
  if (statusFromErr === 429 || message.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini quota reached. Please wait briefly or check Settings > Secrets.',
    };
  }
  return {
    status: 502,
    message: 'Could not reach Google Gemini right now. Your offline controls still work normally.',
  };
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.max(min, Math.min(max, num));
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Strict 16kb JSON cap enforces text-only payloads and rejects audio/binary blobs
  app.use('/api', express.json({ limit: '16kb' }));
  app.use('/api', (err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload is too large. Send plain text only.' });
      return;
    }
    next(err);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      audioUploadAccepted: false,
      retention: 'store-false',
    });
  });

  app.post('/api/gemini/preset-tuner', checkRateLimit, async (req: Request, res: Response) => {
    const parsed = extractSingleTextField(req.body, 'environmentText');
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Google Gemini is not configured in Settings > Secrets. Offline tuning still works locally.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a practical acoustic calibration helper for PingBack, an offline lost-phone finder app. ' +
          'Given a brief plain-text description of a room or situation (no audio is ever sent), recommend safe, effective local trigger and alert settings. ' +
          'Return concise rationale (max 2 sentences). Use higher volume and clapCount 2 or 3 in noisy rooms, gentler sensitivity (higher number 65-85) in quiet rooms, ' +
          'and lower volume (35-60) or notification mode when sleeping/nighttime is requested. Keep clapSensitivity between 15 and 95.',
        input: `Environment description: ${parsed.value}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              presetName: { type: 'string', description: 'Short 2-4 word label for this preset.' },
              rationale: { type: 'string', description: 'Brief 1-2 sentence explanation in plain English.' },
              clapSensitivity: { type: 'integer', description: '15 to 95 (higher catches softer claps).' },
              clapCount: { type: 'integer', description: '1, 2, or 3 claps required.' },
              clapWindowMs: { type: 'integer', description: '1000, 1500, or 2000 ms gap window.' },
              alertMode: { type: 'string', enum: ['ringtone', 'notification'] },
              tonePreset: {
                type: 'string',
                enum: ['classic-ring', 'marimba', 'alert-siren', 'double-ping', 'sonar-beacon'],
              },
              vibrationPattern: {
                type: 'string',
                enum: ['pulse', 'sos', 'heartbeat', 'buzz'],
              },
              flashCadence: {
                type: 'string',
                enum: ['strobe', 'double', 'steady'],
              },
              volume: { type: 'integer', description: '10 to 100 percent.' },
              autoStopSeconds: { type: 'integer', description: '0, 15, 30, or 60 seconds.' },
            },
            required: [
              'presetName',
              'rationale',
              'clapSensitivity',
              'clapCount',
              'clapWindowMs',
              'alertMode',
              'tonePreset',
              'vibrationPattern',
              'flashCadence',
              'volume',
              'autoStopSeconds',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }

      const data = JSON.parse(rawText) as Record<string, unknown>;
      const preset = {
        presetName: typeof data.presetName === 'string' ? data.presetName.slice(0, 48) : 'Custom Room Preset',
        rationale:
          typeof data.rationale === 'string'
            ? data.rationale.slice(0, 260)
            : 'Balanced local clap and alert settings tailored to your description.',
        clapSensitivity: clampNumber(data.clapSensitivity, 15, 95, 62),
        clapCount: VALID_CLAP_COUNTS.has(Number(data.clapCount)) ? Number(data.clapCount) : 2,
        clapWindowMs: VALID_CLAP_WINDOWS.has(Number(data.clapWindowMs)) ? Number(data.clapWindowMs) : 1500,
        alertMode: VALID_ALERT_MODES.has(String(data.alertMode)) ? String(data.alertMode) : 'ringtone',
        tonePreset: VALID_TONE_PRESETS.has(String(data.tonePreset)) ? String(data.tonePreset) : 'classic-ring',
        vibrationPattern: VALID_VIBRATION_PATTERNS.has(String(data.vibrationPattern))
          ? String(data.vibrationPattern)
          : 'pulse',
        flashCadence: VALID_FLASH_CADENCES.has(String(data.flashCadence))
          ? String(data.flashCadence)
          : 'strobe',
        volume: clampNumber(data.volume, 10, 100, 90),
        autoStopSeconds: VALID_AUTO_STOPS.has(Number(data.autoStopSeconds))
          ? Number(data.autoStopSeconds)
          : 30,
      };

      res.json({ preset });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/gemini/recovery-helper', checkRateLimit, async (req: Request, res: Response) => {
    const parsed = extractSingleTextField(req.body, 'situationText');
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Google Gemini is not configured in Settings > Secrets. Use the Find My Device checklist locally.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a calm, practical lost-phone recovery assistant for PingBack. ' +
          'Given a brief plain-text situation (no audio or GPS data is provided), return a concise step-by-step recovery plan (3 to 5 short, actionable steps) ' +
          'and a polite, privacy-safe lock-screen return message draft (under 140 characters, no placeholder personal details—use generic phrasing like "Please call my backup contact to return this phone.").',
        input: `Missing phone situation: ${parsed.value}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string', description: 'One short reassuring summary sentence.' },
              steps: {
                type: 'array',
                items: { type: 'string' },
                description: '3 to 5 short concrete recovery actions.',
              },
              lockScreenMessage: {
                type: 'string',
                description: 'Polite return message under 140 characters.',
              },
            },
            required: ['summary', 'steps', 'lockScreenMessage'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
        return;
      }

      const data = JSON.parse(rawText) as Record<string, unknown>;
      const rawSteps = Array.isArray(data.steps) ? data.steps : [];
      const steps = rawSteps
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim().slice(0, 180))
        .slice(0, 6);

      res.json({
        plan: {
          summary:
            typeof data.summary === 'string'
              ? data.summary.trim().slice(0, 200)
              : 'Follow these quick steps to locate your device safely.',
          steps:
            steps.length > 0
              ? steps
              : [
                  'Clap loudly in each room or check silent corners under cushions.',
                  'Open Google Find My Device from another phone or computer.',
                  'Lock your screen remotely with a backup contact message.',
                ],
          lockScreenMessage:
            typeof data.lockScreenMessage === 'string'
              ? data.lockScreenMessage.trim().slice(0, 160)
              : 'This phone is misplaced. Please call the backup contact shown to return it. Thank you!',
        },
      });
    } catch (err) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Return 404 JSON for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProduction) {
    // Serve a zero-WebSocket /@vite/client shim in dev preview because HMR is disabled
    // behind the reverse proxy; prevents Vite 8's client from attempting wss://:24678.
    const viteClientShim = `
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`;
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(viteClientShim);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PingBack server listening on http://localhost:${PORT}`);
  });
}

void startServer();
