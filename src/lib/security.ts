import { PinVerifier } from '../types';

const PBKDF2_ITERATIONS = 120_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const buffer = new ArrayBuffer(len);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export async function derivePinHash(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Secure PIN encryption is unavailable in this browser context.');
  }
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return new Uint8Array(bits);
}

export async function createPinVerifier(pin: string): Promise<PinVerifier> {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const saltBuf = new ArrayBuffer(16);
  const salt = new Uint8Array(saltBuf);
  window.crypto.getRandomValues(salt);
  const hash = await derivePinHash(pin, salt, PBKDF2_ITERATIONS);

  return {
    saltHex: bytesToHex(salt),
    hashHex: bytesToHex(hash),
    iterations: PBKDF2_ITERATIONS,
    length: pin.length,
    updatedAt: Date.now(),
  };
}

export async function verifyPin(pin: string, verifier: PinVerifier): Promise<boolean> {
  if (!isValidPinFormat(pin)) return false;
  try {
    const salt = hexToBytes(verifier.saltHex);
    const expected = hexToBytes(verifier.hashHex);
    const actual = await derivePinHash(pin, salt, verifier.iterations || PBKDF2_ITERATIONS);
    return constantTimeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function isSafeExternalUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
