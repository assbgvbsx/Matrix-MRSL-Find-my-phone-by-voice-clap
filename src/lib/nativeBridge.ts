import { PingBackSettings, VibrationPatternId } from '../types';

export interface NativeGuardStatus {
  isNativeAndroid: boolean;
  serviceRunning: boolean;
  alertActive: boolean;
  micGranted: boolean;
  cameraGranted: boolean;
  notificationsGranted: boolean;
  batteryUnrestricted: boolean;
  hasVibrator?: boolean;
  chargerConnected?: boolean;
  batteryLevel?: number;
}

interface NativeGuardOptions {
  sensitivity: number;
  clapCount: number;
  clapWindowMs: number;
  vibrationEnabled: boolean;
  vibrationPattern: VibrationPatternId;
  flashEnabled: boolean;
  flashCadence: string;
  alertMode: string;
  autoStopSeconds: number;
  volume: number;
  chargerAlarmEnabled: boolean;
  motionAlarmEnabled: boolean;
  motionSensitivity: number;
  collisionAlarmEnabled: boolean;
  collisionSensitivity: number;
}

interface PingBackNativePlugin {
  getStatus: () => Promise<NativeGuardStatus>;
  vibratePattern: (options: { patternId: VibrationPatternId; repeat: boolean }) => Promise<{ vibrated: boolean }>;
  stopVibration: () => Promise<void>;
  startBackgroundGuard: (options: NativeGuardOptions) => Promise<{ started: boolean }>;
  updateSecurityGuards: (options: NativeGuardOptions) => Promise<void>;
  stopBackgroundGuard: () => Promise<void>;
  triggerTestAlert: (options: Partial<NativeGuardOptions>) => Promise<void>;
  triggerSosAlert: (options: Partial<NativeGuardOptions>) => Promise<void>;
  stopAlert: () => Promise<void>;
  requestBatteryExemption: () => Promise<void>;
}

function getNativePlugin(): PingBackNativePlugin | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { PingBackNative?: PingBackNativePlugin };
    };
  };
  return w.Capacitor?.Plugins?.PingBackNative ?? null;
}

function buildOptions(settings: PingBackSettings): NativeGuardOptions {
  return {
    sensitivity: settings.clapSensitivity,
    clapCount: settings.clapCount,
    clapWindowMs: settings.clapWindowMs,
    vibrationEnabled: settings.vibrationEnabled,
    vibrationPattern: settings.vibrationPattern,
    flashEnabled: settings.cameraTorchEnabled,
    flashCadence: settings.flashCadence,
    alertMode: settings.alertMode,
    autoStopSeconds: settings.autoStopSeconds,
    volume: settings.volume,
    chargerAlarmEnabled: settings.chargerAlarmEnabled,
    motionAlarmEnabled: settings.motionAlarmEnabled,
    motionSensitivity: settings.motionSensitivity,
    collisionAlarmEnabled: settings.collisionAlarmEnabled,
    collisionSensitivity: settings.collisionSensitivity,
  };
}

export function isNativeAndroidApp(): boolean {
  return getNativePlugin() !== null;
}

export async function getNativeGuardStatus(): Promise<NativeGuardStatus | null> {
  const plugin = getNativePlugin();
  if (!plugin) return null;
  try {
    return await plugin.getStatus();
  } catch {
    return null;
  }
}

export async function vibrateNativePattern(
  patternId: VibrationPatternId,
  repeat: boolean
): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.vibratePattern({ patternId, repeat });
    return Boolean(res?.vibrated);
  } catch {
    return false;
  }
}

export async function stopNativeVibration(): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin) return;
  try {
    await plugin.stopVibration();
  } catch {
    // Ignore
  }
}

export async function startNativeBackgroundGuard(
  settings: PingBackSettings
): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    const res = await plugin.startBackgroundGuard(buildOptions(settings));
    return Boolean(res?.started);
  } catch {
    return false;
  }
}

export async function syncNativeSecurityGuards(
  settings: PingBackSettings
): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin) return;
  try {
    await plugin.updateSecurityGuards(buildOptions(settings));
  } catch {
    // Ignore
  }
}

export async function stopNativeBackgroundGuard(): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin) return;
  try {
    await plugin.stopBackgroundGuard();
  } catch {
    // Ignore
  }
}

export async function triggerNativeTestAlert(
  settings: PingBackSettings
): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    await plugin.triggerTestAlert(buildOptions(settings));
    return true;
  } catch {
    return false;
  }
}

export async function triggerNativeSosAlert(
  settings: PingBackSettings
): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    await plugin.triggerSosAlert(buildOptions(settings));
    return true;
  } catch {
    return false;
  }
}

export async function stopNativeAlert(): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin) return;
  try {
    await plugin.stopAlert();
  } catch {
    // Ignore
  }
}

export async function requestBatteryOptimizationExemption(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  try {
    await plugin.requestBatteryExemption();
    return true;
  } catch {
    return false;
  }
}
