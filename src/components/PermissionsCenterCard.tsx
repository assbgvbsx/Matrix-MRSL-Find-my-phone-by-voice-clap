import React, { useState } from 'react';
import {
  BatteryCharging,
  BellOff,
  CheckCircle2,
  Layers,
  Lock,
  MapPin,
  Mic,
  Power,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wifi,
} from 'lucide-react';
import {
  lockDeviceScreenNow,
  NativeGuardStatus,
  openNativeAppDetailsSettings,
  openNativeOemAutostartSettings,
  openNativeUnrestrictedDataSettings,
  requestDeviceAdminActivation,
  requestDndBypassAccess,
  requestNativeLocationPermission,
  requestOverlayAccess,
  setNativeBootAutoStart,
} from '../lib/nativeBridge';
import { ToggleSwitch } from './ToggleSwitch';

interface PermissionsCenterCardProps {
  nativeStatus: NativeGuardStatus | null;
  onRefreshNativeStatus: () => Promise<NativeGuardStatus | null>;
  onRequestBatteryExemption: () => void;
}

function getOemHint(manufacturer?: string): { title: string; detail: string } {
  const m = (manufacturer || '').toLowerCase();
  if (m.includes('realme') || m.includes('oppo') || m.includes('oneplus')) {
    return {
      title: `${manufacturer || 'Realme'} Auto-Launch & Background`,
      detail: 'Turn on Auto-launch and Allow background activity in Realme/ColorOS Battery settings so locked-screen guards never stop.',
    };
  }
  if (m.includes('xiaomi') || m.includes('redmi') || m.includes('poco')) {
    return {
      title: `${manufacturer || 'Xiaomi'} Autostart & No Restrictions`,
      detail: 'Enable Autostart and set Battery Saver to No Restrictions inside MIUI/HyperOS Security settings.',
    };
  }
  if (m.includes('vivo') || m.includes('iqoo')) {
    return {
      title: `${manufacturer || 'Vivo'} Background High Power`,
      detail: 'Allow Autostart and High background power consumption so screen-off alarms keep running.',
    };
  }
  if (m.includes('samsung')) {
    return {
      title: 'Samsung Never Sleeping Apps',
      detail: 'Add PingBack to Never sleeping apps in Device Care and set Battery to Unrestricted.',
    };
  }
  if (m.includes('huawei') || m.includes('honor')) {
    return {
      title: `${manufacturer || 'Huawei'} Manual Launch`,
      detail: 'Switch App Launch to Manage manually and keep Auto-launch and Run in background enabled.',
    };
  }
  return {
    title: 'Phone Auto-Start & Background Control',
    detail: 'Allow unrestricted background running in your phone vendor battery manager so guards survive screen-off sleep.',
  };
}

export const PermissionsCenterCard: React.FC<PermissionsCenterCardProps> = ({
  nativeStatus,
  onRefreshNativeStatus,
  onRequestBatteryExemption,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const isNative = Boolean(nativeStatus?.isNativeAndroid);
  const oem = getOemHint(nativeStatus?.oemManufacturer);

  const deviceAdminActive = Boolean(nativeStatus?.deviceAdminActive);
  const batteryUnrestricted = Boolean(nativeStatus?.batteryUnrestricted);
  const dataUnrestricted = nativeStatus?.dataUnrestricted !== false;
  const dndAccessGranted = Boolean(nativeStatus?.dndAccessGranted);
  const overlayGranted = Boolean(nativeStatus?.overlayGranted);
  const bootAutoStart = nativeStatus?.bootAutoStartEnabled !== false;
  const locationGranted = Boolean(nativeStatus?.locationGranted);
  const bgLocationGranted = Boolean(nativeStatus?.backgroundLocationGranted);
  const micGranted = Boolean(nativeStatus?.micGranted);
  const cameraGranted = Boolean(nativeStatus?.cameraGranted);
  const notificationsGranted = Boolean(nativeStatus?.notificationsGranted);

  const readyCount = isNative
    ? [
        deviceAdminActive,
        batteryUnrestricted,
        dataUnrestricted,
        dndAccessGranted,
        overlayGranted,
        bootAutoStart,
        bgLocationGranted || locationGranted,
        micGranted && notificationsGranted,
        cameraGranted,
      ].filter(Boolean).length
    : 0;

  const notify = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 4500);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshNativeStatus();
      notify('System permission status refreshed.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleDeviceAdmin = async () => {
    const ok = await requestDeviceAdminActivation();
    if (ok) {
      notify('Tap "Activate this device admin app" to enable instant Lock Screen.');
    }
  };

  const handleLockNow = async () => {
    const locked = await lockDeviceScreenNow();
    if (!locked) {
      notify('Activate Device Admin first to lock your screen instantly.');
    }
  };

  const handleOverlay = async () => {
    const ok = await requestOverlayAccess();
    if (ok) {
      notify('Turn on "Allow display over other apps" for lock-screen wake alerts.');
    }
  };

  const handleDnd = async () => {
    const ok = await requestDndBypassAccess();
    if (ok) {
      notify('Enable PingBack so sirens and vibrations can bypass Do Not Disturb.');
    }
  };

  const handleData = async () => {
    const ok = await openNativeUnrestrictedDataSettings();
    if (ok) {
      notify('Allow Unrestricted Data Usage for reliable background operation.');
    }
  };

  const handleOemAutostart = async () => {
    const ok = await openNativeOemAutostartSettings();
    if (ok) {
      notify('Enable Auto-launch / Allow background activity, then return to PingBack.');
    }
  };

  const handleLocation = async () => {
    if (!locationGranted) {
      const granted = await requestNativeLocationPermission();
      await onRefreshNativeStatus();
      notify(
        granted
          ? 'Location allowed. Open App Settings to switch to "Allow all the time" for locked-screen tracking.'
          : 'Location permission denied. You can enable it anytime in App Settings.'
      );
      return;
    }
    const ok = await openNativeAppDetailsSettings();
    if (ok) {
      notify('Open Permissions → Location → select "Allow all the time".');
    }
  };

  const handleBootToggle = async (next: boolean) => {
    await setNativeBootAutoStart(next);
    await onRefreshNativeStatus();
    notify(
      next
        ? 'PingBack will restore armed guards after your phone restarts.'
        : 'Auto-start after reboot turned off.'
    );
  };

  const actionBtnClass =
    'inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 py-2 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#ECEFF3] whitespace-nowrap dark:border-[#2C313B] dark:bg-[#1E222C] dark:text-[#F3F4F6] dark:hover:bg-[#262B37]';

  const statusText = (ok: boolean, yesLabel: string, noLabel: string) => (
    <span
      className={`text-xs font-medium ${
        ok ? 'text-[#15803D] dark:text-[#4ADE80]' : 'text-[#C63614] dark:text-[#FCA997]'
      }`}
    >
      {ok ? yesLabel : noLabel}
    </span>
  );

  return (
    <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            <ShieldCheck className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
            <span>Device Administration & System Access</span>
          </div>
          <h2 className="font-display mt-1.5 text-xl font-semibold text-[#111318] dark:text-white">
            Permissions & Screen-Off Center
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#5A6270] dark:text-[#9CA3AF]">
            {isNative
              ? 'Grant these legitimate Android security permissions so PingBack can keep running with the screen off, ring through Silent/DND, restart after reboot, and lock your screen on demand.'
              : 'All permissions below are pre-wired inside PingBack-Android.apk. Open this card inside the installed APK for live checks and one-tap Android Settings shortcuts.'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {isNative && (
            <span className="font-mono text-xs font-semibold tabular-nums text-[#111318] dark:text-white">
              {readyCount}/9 ready
            </span>
          )}
          {isNative && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 text-xs font-medium text-[#111318] transition-colors hover:bg-[#ECEFF3] disabled:opacity-50 dark:border-[#2C313B] dark:bg-[#1E222C] dark:text-white"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {isNative ? (
        <div className="mt-5 divide-y divide-[#ECEEF2] border-t border-[#ECEEF2] dark:divide-[#242934] dark:border-[#242934]">
          {/* 1. Device Administrator */}
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#E54823]" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Device Administrator
                  </p>
                  {statusText(deviceAdminActive, 'Active', 'Not enabled')}
                </div>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Grants the standard <span className="font-medium text-[#374151] dark:text-[#CBD5E1]">force-lock</span> policy only, enabling instant Lock Screen anytime.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {deviceAdminActive && (
                <button
                  type="button"
                  onClick={() => void handleLockNow()}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#E54823] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#CC3D1C] whitespace-nowrap"
                >
                  Lock Screen Now
                </button>
              )}
              <button type="button" onClick={() => void handleDeviceAdmin()} className={actionBtnClass}>
                {deviceAdminActive ? 'Manage Admin' : 'Activate Admin'}
              </button>
            </div>
          </div>

          {/* 2. Unrestricted Battery */}
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <BatteryCharging className="mt-0.5 h-4 w-4 shrink-0 text-[#E54823]" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Unrestricted Battery
                  </p>
                  {statusText(batteryUnrestricted, 'Unrestricted', 'Optimized / restricted')}
                </div>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Stops Android Doze mode from pausing screen-off clap, motion, charger, and collision guards.
                </p>
              </div>
            </div>
            <button type="button" onClick={onRequestBatteryExemption} className={actionBtnClass}>
              {batteryUnrestricted ? 'Review Battery' : 'Allow Unrestricted'}
            </button>
          </div>

          {/* 3. Unrestricted Background Data / Network */}
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-[#E54823]" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Unrestricted Background Data
                  </p>
                  {statusText(dataUnrestricted, 'Unrestricted', 'Data Saver active')}
                </div>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Allows unrestricted mobile data when you open Google Find Hub or share emergency maps while Data Saver is on.
                </p>
              </div>
            </div>
            <button type="button" onClick={() => void handleData()} className={actionBtnClass}>
              Data Settings
            </button>
          </div>

          {/* 4. OEM Auto-Start & Background Manager */}
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#E54823]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#111318] dark:text-white">
                  {oem.title}
                </p>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  {oem.detail}
                </p>
              </div>
            </div>
            <button type="button" onClick={() => void handleOemAutostart()} className={actionBtnClass}>
              Open Auto-Start
            </button>
          </div>

          {/* 5. Do Not Disturb Override */}
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <BellOff className="mt-0.5 h-4 w-4 shrink-0 text-[#E54823]" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Do Not Disturb Override
                  </p>
                  {statusText(dndAccessGranted, 'Allowed', 'Not enabled')}
                </div>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Lets lost-phone and anti-theft sirens cut through Silent and Do Not Disturb mode.
                </p>
              </div>
            </div>
            <button type="button" onClick={() => void handleDnd()} className={actionBtnClass}>
              {dndAccessGranted ? 'Manage DND' : 'Allow DND Bypass'}
            </button>
          </div>

          {/* 6. Display Over Other Apps */}
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#E54823]" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Display Over Other Apps
                  </p>
                  {statusText(overlayGranted, 'Allowed', 'Not enabled')}
                </div>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Ensures emergency alerts wake above the lock screen and other open apps reliably.
                </p>
              </div>
            </div>
            <button type="button" onClick={() => void handleOverlay()} className={actionBtnClass}>
              {overlayGranted ? 'Manage Overlay' : 'Allow Overlay'}
            </button>
          </div>

          {/* 7. Auto-Start After Reboot */}
          <div className="flex items-center justify-between gap-4 py-4">
            <div className="flex min-w-0 items-start gap-3">
              <Power className="mt-0.5 h-4 w-4 shrink-0 text-[#E54823]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#111318] dark:text-white">
                  Auto-Start After Phone Reboot
                </p>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Restores guards you left armed after restart (on Android 14+, posts a one-tap re-arm reminder if the OS restricts direct mic launch).
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={bootAutoStart}
              onChange={(val) => void handleBootToggle(val)}
              label="Toggle auto-start after phone reboot"
            />
          </div>

          {/* 8. Location & Allow All the Time */}
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E54823]" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Location & Background Access
                  </p>
                  {statusText(
                    bgLocationGranted,
                    'All the time',
                    locationGranted ? 'While using app' : 'Not granted'
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Choose &ldquo;Allow all the time&rdquo; in App Settings for low-battery and live local GPS snapshots. Coordinates stay on device.
                </p>
              </div>
            </div>
            <button type="button" onClick={() => void handleLocation()} className={actionBtnClass}>
              {!locationGranted
                ? 'Grant Location'
                : bgLocationGranted
                  ? 'App Settings'
                  : 'Set All the Time'}
            </button>
          </div>

          {/* 9. Microphone, Camera & Notifications */}
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <Mic className="mt-0.5 h-4 w-4 shrink-0 text-[#E54823]" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Mic, Camera & Notifications
                  </p>
                  {statusText(
                    micGranted && cameraGranted && notificationsGranted,
                    'All allowed',
                    [
                      !micGranted ? 'Mic off' : null,
                      !cameraGranted ? 'Camera off' : null,
                      !notificationsGranted ? 'Alerts off' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Required for offline clap detection, LED torch & intruder selfies, and full-screen alarm notifications.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void openNativeAppDetailsSettings()}
              className={actionBtnClass}
            >
              App Permissions
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-2.5 border-t border-[#ECEEF2] pt-5 sm:grid-cols-2 dark:border-[#242934]">
          {[
            'Device Administrator (force-lock policy & instant Lock Screen)',
            'Unrestricted Battery Exemption (survives Android Doze sleep)',
            'Unrestricted Background Data Settings shortcut',
            'OEM Auto-Start shortcut (Realme, Oppo, Xiaomi, Vivo, Samsung)',
            'Do Not Disturb Bypass (ring & vibrate through Silent mode)',
            'Display Over Other Apps & Full-Screen Lock-Screen Wake Alert',
            'Auto-Start After Reboot (with Android 14+ safe fallback)',
            'Fine, Coarse & Background Location + Microphone & Camera',
          ].map((item) => (
            <div
              key={item}
              className="flex items-start gap-2.5 rounded-xl bg-[#F5F6F8] px-3.5 py-2.5 text-xs text-[#374151] dark:bg-[#0D0F13] dark:text-[#CBD5E1]"
            >
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E54823]" aria-hidden="true" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}

      {feedback && (
        <p className="mt-3 text-xs font-medium text-[#E54823]">{feedback}</p>
      )}

      <div className="mt-5 border-t border-[#ECEEF2] pt-4 text-xs leading-relaxed text-[#6B7280] dark:border-[#242934] dark:text-[#9CA3AF]">
        <span className="font-semibold text-[#111318] dark:text-[#E5E7EB]">
          Zero spyware guarantee:
        </span>{' '}
        PingBack uses only standard, user-revocable Android security permissions. It does not request invasive Accessibility Service access to read OTPs, keystrokes, or other apps, and you can revoke Device Admin anytime in Android Settings.
      </div>
    </section>
  );
};
