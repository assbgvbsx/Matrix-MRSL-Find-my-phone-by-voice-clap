import { DeviceIdentity, GpsSnapshot, RecoveryCard } from '../types';

export type ImeiValidation =
  | { state: 'empty'; message: string }
  | { state: 'incomplete'; message: string }
  | { state: 'valid'; message: string }
  | { state: 'invalid'; message: string };

/**
 * Validates a 15-digit IMEI using the standard GSM Luhn checksum algorithm.
 * Runs 100% locally — never sends the IMEI to any server.
 */
export function validateImei(raw: string): ImeiValidation {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 0) {
    return { state: 'empty', message: 'Dial *#06# on your phone to view IMEI.' };
  }
  if (digits.length < 15) {
    return { state: 'incomplete', message: `${digits.length}/15 digits entered.` };
  }
  if (digits.length > 15) {
    return { state: 'invalid', message: 'IMEI must be exactly 15 digits.' };
  }

  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let d = Number(digits[i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }

  if (sum % 10 === 0) {
    return { state: 'valid', message: 'Valid 15-digit IMEI checksum.' };
  }
  return { state: 'invalid', message: 'Checksum mismatch — double-check the digits from *#06#.' };
}

/** Formats a 15-digit IMEI cleanly for quick reading (TAC / FAC / SNR / CD). */
export function formatImei(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 15);
  const parts = [
    digits.slice(0, 2),
    digits.slice(2, 8),
    digits.slice(8, 14),
    digits.slice(14, 15),
  ].filter(Boolean);
  return parts.join(' ');
}

export function buildTheftReport(
  identity: DeviceIdentity,
  gpsSnapshot: GpsSnapshot | null,
  recoveryCard: RecoveryCard
): string {
  const lines: string[] = [
    'LOST / STOLEN PHONE REPORT',
    `Generated: ${new Date().toLocaleString()}`,
    '',
  ];
  if (recoveryCard.ownerName.trim()) {
    lines.push(`Owner: ${recoveryCard.ownerName.trim()}`);
  }
  if (recoveryCard.backupContact.trim()) {
    lines.push(`Contact: ${recoveryCard.backupContact.trim()}`);
  }
  if (identity.deviceModel.trim()) {
    lines.push(`Device Model: ${identity.deviceModel.trim()}`);
  }
  if (identity.imei1) {
    lines.push(`IMEI 1: ${identity.imei1}`);
  }
  if (identity.imei2) {
    lines.push(`IMEI 2: ${identity.imei2}`);
  }
  if (identity.serialNumber.trim()) {
    lines.push(`Serial Number: ${identity.serialNumber.trim()}`);
  }
  if (identity.carrierNote.trim()) {
    lines.push(`Carrier / SIM: ${identity.carrierNote.trim()}`);
  }
  if (gpsSnapshot) {
    lines.push('');
    lines.push(
      `Last Local GPS: ${gpsSnapshot.latitude.toFixed(6)}, ${gpsSnapshot.longitude.toFixed(6)} (±${gpsSnapshot.accuracyMeters}m)`
    );
    lines.push(`Map Link: https://maps.google.com/?q=${gpsSnapshot.latitude},${gpsSnapshot.longitude}`);
    lines.push(`Saved At: ${new Date(gpsSnapshot.capturedAt).toLocaleString()}`);
  }
  return lines.join('\n');
}

export function buildSosShareText(
  sosMessage: string,
  gpsSnapshot: GpsSnapshot | null,
  identity: DeviceIdentity
): string {
  const parts: string[] = [sosMessage.trim() || 'Emergency! Please check my last location.'];
  if (gpsSnapshot) {
    parts.push(
      `Location: https://maps.google.com/?q=${gpsSnapshot.latitude},${gpsSnapshot.longitude}`
    );
  }
  if (identity.deviceModel.trim() || identity.imei1) {
    const dev = [identity.deviceModel.trim(), identity.imei1 ? `IMEI ${identity.imei1}` : '']
      .filter(Boolean)
      .join(' · ');
    parts.push(`Device: ${dev}`);
  }
  return parts.join('\n');
}
