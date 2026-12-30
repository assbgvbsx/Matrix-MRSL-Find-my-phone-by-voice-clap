import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Clock,
  Moon,
  Radio,
  Shield,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { AcousticMetrics, ClapDetector } from './lib/clapDetector';
import { alertEngine, detectCapabilities } from './lib/alertEngine';
import {
  clearDeviceIdentity,
  clearDuressPinVerifier,
  clearEvidenceClips,
  clearGpsSnapshot,
  clearIntruderSnapshots,
  clearPinVerifier,
  deleteEvidenceClip,
  deleteIntruderSnapshot,
  loadDeviceIdentity,
  loadDuressPinVerifier,
  loadEvidenceClips,
  loadFindChecklist,
  loadGpsSnapshot,
  loadHistory,
  loadIntruderSnapshots,
  loadPinVerifier,
  loadRecoveryCard,
  loadSettings,
  saveDeviceIdentity,
  saveDuressPinVerifier,
  saveEvidenceClip,
  saveFindChecklist,
  saveGpsSnapshot,
  saveHistory,
  saveIntruderSnapshot,
  savePinVerifier,
  saveRecoveryCard,
  saveSettings,
  wipeAllLocalData,
} from './lib/storage';
import { recordLocalAudioClip } from './lib/evidenceRecorder';
import { VoiceDetector } from './lib/voiceDetector';
import {
  getNativeGuardStatus,
  NativeGuardStatus,
  requestBatteryOptimizationExemption,
  startNativeBackgroundGuard,
  stopNativeAlert,
  stopNativeBackgroundGuard,
  syncNativeSecurityGuards,
  triggerNativeSosAlert,
  triggerNativeTestAlert,
} from './lib/nativeBridge';
import {
  BatteryManagerLike,
  captureIntruderSelfie,
  getBatteryManager,
  isBatteryApiSupported,
  isMotionSupported,
  requestMotionPermission,
} from './lib/securitySensors';
import {
  ActiveAlertInfo,
  AudioEvidenceClip,
  DEFAULT_DEVICE_IDENTITY,
  DEFAULT_FIND_CHECKLIST,
  DEFAULT_RECOVERY_CARD,
  DEFAULT_SETTINGS,
  DeviceIdentity,
  FindChecklistState,
  GeminiPresetSuggestion,
  GpsSnapshot,
  HistoryEntry,
  IntruderSnapshot,
  NavTab,
  PinVerifier,
  PingBackSettings,
  RecoveryCard,
  TriggerSource,
  VoicePhrase,
} from './types';
import { AlertOverlay } from './components/AlertOverlay';
import { AlertView } from './components/AlertView';
import { CollisionCountdownOverlay } from './components/CollisionCountdownOverlay';
import { FakeAirplaneOverlay } from './components/FakeAirplaneOverlay';
import { FakePowerOffOverlay } from './components/FakePowerOffOverlay';
import { FindPrivacyView } from './components/FindPrivacyView';
import { HistoryView } from './components/HistoryView';
import { MonitorView } from './components/MonitorView';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { TriggersView } from './components/TriggersView';
import { VoiceConsentModal } from './components/VoiceConsentModal';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'monitor', label: 'Monitor', icon: Radio },
  { id: 'triggers', label: 'Triggers', icon: SlidersHorizontal },
  { id: 'alert', label: 'Alert', icon: BellRing },
  { id: 'find', label: 'Security', icon: Shield },
  { id: 'history', label: 'History', icon: Clock },
];

export default function App() {
  const [settings, setSettings] = useState<PingBackSettings>(() => loadSettings());
  const [deviceIdentity, setDeviceIdentity] = useState<DeviceIdentity>(() => loadDeviceIdentity());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [recoveryCard, setRecoveryCard] = useState<RecoveryCard>(() => loadRecoveryCard());
  const [gpsSnapshot, setGpsSnapshot] = useState<GpsSnapshot | null>(() => loadGpsSnapshot());
  const [checklist, setChecklist] = useState<FindChecklistState>(() => loadFindChecklist());
  const [pinVerifier, setPinVerifier] = useState<PinVerifier | null>(() => loadPinVerifier());
  const [duressPinVerifier, setDuressPinVerifier] = useState<PinVerifier | null>(() =>
    loadDuressPinVerifier()
  );
  const [vaultUnlocked, setVaultUnlocked] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('monitor');
  const [showVoiceConsent, setShowVoiceConsent] = useState(false);
  const [pendingPhraseIds, setPendingPhraseIds] = useState<string[] | undefined>(undefined);

  const [isArmed, setIsArmed] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<AcousticMetrics | null>(null);
  const [clapTickCount, setClapTickCount] = useState(0);

  const [voiceStatus, setVoiceStatus] = useState<'listening' | 'paused' | 'unsupported' | 'error' | 'idle'>('idle');
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');

  const [activeAlert, setActiveAlert] = useState<ActiveAlertInfo | null>(null);
  const [flashOn, setFlashOn] = useState(false);
  const [torchStatus, setTorchStatus] = useState<'active' | 'unsupported' | 'denied' | 'off'>('off');
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const [nativeStatus, setNativeStatus] = useState<NativeGuardStatus | null>(null);
  const [nativeBusy, setNativeBusy] = useState(false);
  const [nativeFeedback, setNativeFeedback] = useState<string | null>(null);

  // Anti-theft security suite state
  const [motionCountdown, setMotionCountdown] = useState(0);
  const [collisionCountdown, setCollisionCountdown] = useState(0);
  const [isCharging, setIsCharging] = useState<boolean | null>(null);
  const [batteryPct, setBatteryPct] = useState<number | null>(null);
  const [intruderSnapshots, setIntruderSnapshots] = useState<IntruderSnapshot[]>([]);
  const [evidenceClips, setEvidenceClips] = useState<AudioEvidenceClip[]>([]);
  const [liveTracking, setLiveTracking] = useState(false);
  const [livePointsCount, setLivePointsCount] = useState(0);
  const [liveGpsNote, setLiveGpsNote] = useState<string | null>(null);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioNote, setAudioNote] = useState<string | null>(null);
  const [securityNote, setSecurityNote] = useState<string | null>(null);
  const [fakePowerOffActive, setFakePowerOffActive] = useState(false);
  const [fakeAirplaneActive, setFakeAirplaneActive] = useState(false);

  const capabilities = useMemo(() => detectCapabilities(), []);
  const motionSupported = useMemo(() => isMotionSupported(), []);
  const chargerSupported = useMemo(
    () => Boolean(nativeStatus?.isNativeAndroid) || isBatteryApiSupported(),
    [nativeStatus?.isNativeAndroid]
  );

  const motionTimerRef = useRef<number | null>(null);
  const motionArmedAtRef = useRef<number>(0);
  const collisionTimerRef = useRef<number | null>(null);
  const collisionCooldownUntilRef = useRef<number>(0);
  const geoWatchIdRef = useRef<number | null>(null);
  const stopAudioClipRef = useRef<(() => void) | null>(null);
  const audioTimerRef = useRef<number | null>(null);
  const prevChargingRef = useRef<boolean | null>(null);
  const lowBatterySavedRef = useRef(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const activeAlertRef = useRef<ActiveAlertInfo | null>(null);
  activeAlertRef.current = activeAlert;

  const clapDetectorRef = useRef<ClapDetector | null>(null);
  const voiceDetectorRef = useRef<VoiceDetector | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const unmuteTimerRef = useRef<number | null>(null);
  const clapResetTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const nativeSyncTimerRef = useRef<number | null>(null);
  const screenStrobeTimerRef = useRef<number | null>(null);

  const refreshNativeStatus = useCallback(async () => {
    const status = await getNativeGuardStatus();
    setNativeStatus(status);
    return status;
  }, []);

  useEffect(() => {
    void refreshNativeStatus();
    void loadIntruderSnapshots().then(setIntruderSnapshots);
    void loadEvidenceClips().then(setEvidenceClips);
  }, [refreshNativeStatus]);

  // Keep running native screen-off service aligned with user trigger/alert/security settings
  useEffect(() => {
    if (!nativeStatus?.isNativeAndroid) return;
    if (nativeSyncTimerRef.current !== null) {
      window.clearTimeout(nativeSyncTimerRef.current);
    }
    nativeSyncTimerRef.current = window.setTimeout(() => {
      if (nativeStatus.serviceRunning) {
        void startNativeBackgroundGuard(settingsRef.current);
      } else {
        void syncNativeSecurityGuards(settingsRef.current);
      }
    }, 350);
    return () => {
      if (nativeSyncTimerRef.current !== null) {
        window.clearTimeout(nativeSyncTimerRef.current);
        nativeSyncTimerRef.current = null;
      }
    };
  }, [
    nativeStatus?.isNativeAndroid,
    nativeStatus?.serviceRunning,
    settings.clapSensitivity,
    settings.clapCount,
    settings.clapWindowMs,
    settings.vibrationEnabled,
    settings.vibrationPattern,
    settings.cameraTorchEnabled,
    settings.flashCadence,
    settings.alertMode,
    settings.autoStopSeconds,
    settings.volume,
    settings.chargerAlarmEnabled,
    settings.motionAlarmEnabled,
    settings.motionSensitivity,
    settings.collisionAlarmEnabled,
    settings.collisionSensitivity,
  ]);

  // Sync theme to <html> and meta theme-color
  useEffect(() => {
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0D0F13' : '#F5F6F8');
    }
  }, [settings.theme]);

  // Persist local stores
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    saveRecoveryCard(recoveryCard);
  }, [recoveryCard]);

  useEffect(() => {
    saveFindChecklist(checklist);
  }, [checklist]);

  useEffect(() => {
    saveDeviceIdentity(deviceIdentity);
  }, [deviceIdentity]);

  // Live-update running detector configurations
  useEffect(() => {
    clapDetectorRef.current?.updateConfig({
      enabled: settings.clapEnabled,
      sensitivity: settings.clapSensitivity,
      requiredClaps: settings.clapCount,
      windowMs: settings.clapWindowMs,
    });
  }, [settings.clapEnabled, settings.clapSensitivity, settings.clapCount, settings.clapWindowMs]);

  useEffect(() => {
    voiceDetectorRef.current?.updatePhrases(settings.voicePhrases);
  }, [settings.voicePhrases]);

  const canUseVoice =
    settings.voiceEnabled &&
    settings.voiceConsentAccepted &&
    !settings.strictOfflineMode;

  // Start or stop voice recognition strictly respecting consent & offline mode
  useEffect(() => {
    if (!isArmed) return;
    if (canUseVoice) {
      if (!voiceDetectorRef.current) {
        const vd = new VoiceDetector(
          settingsRef.current.voicePhrases,
          settingsRef.current.voiceLanguage,
          {
            onTranscript: (text) => setTranscript(text),
            onMatch: (phrase: VoicePhrase, heard: string) => {
              triggerAlertRef.current('voice', `Heard "${phrase.label}" (${heard})`);
            },
            onStatusChange: (status, message) => {
              setVoiceStatus(status);
              setVoiceNote(message ?? null);
            },
          }
        );
        voiceDetectorRef.current = vd;
        vd.start();
      }
    } else if (voiceDetectorRef.current) {
      voiceDetectorRef.current.stop();
      voiceDetectorRef.current = null;
      setVoiceStatus('idle');
      setTranscript('');
      setVoiceNote(
        settings.strictOfflineMode
          ? 'Strict Offline Mode on — audio stays on device.'
          : 'Offline claps active · Voice phrases opt-in.'
      );
    }
  }, [isArmed, canUseVoice, settings.strictOfflineMode]);

  // Restart voice detector if language changes while armed and opted in
  const prevLangRef = useRef(settings.voiceLanguage);
  useEffect(() => {
    if (prevLangRef.current !== settings.voiceLanguage) {
      prevLangRef.current = settings.voiceLanguage;
      if (isArmed && canUseVoice && voiceDetectorRef.current) {
        voiceDetectorRef.current.stop();
        voiceDetectorRef.current = null;
        const vd = new VoiceDetector(
          settingsRef.current.voicePhrases,
          settings.voiceLanguage,
          {
            onTranscript: (text) => setTranscript(text),
            onMatch: (phrase: VoicePhrase, heard: string) => {
              triggerAlertRef.current('voice', `Heard "${phrase.label}" (${heard})`);
            },
            onStatusChange: (status, message) => {
              setVoiceStatus(status);
              setVoiceNote(message ?? null);
            },
          }
        );
        voiceDetectorRef.current = vd;
        vd.start();
      }
    }
  }, [isArmed, canUseVoice, settings.voiceLanguage]);

  const stopAlert = useCallback(() => {
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (screenStrobeTimerRef.current !== null) {
      window.clearInterval(screenStrobeTimerRef.current);
      screenStrobeTimerRef.current = null;
    }
    alertEngine.stopAlert();
    void stopNativeAlert();
    setFlashOn(false);
    setTorchStatus('off');

    const current = activeAlertRef.current;
    if (current) {
      const durationSec = Math.max(1, Math.round((Date.now() - current.startedAt) / 1000));
      const entry: HistoryEntry = {
        id: current.id,
        source: current.source,
        detail: current.detail,
        timestamp: current.startedAt,
        durationSec,
        peakLevel: current.peakLevel,
      };
      setHistory((prev) => [entry, ...prev].slice(0, 50));
      setActiveAlert(null);
    }

    if (unmuteTimerRef.current !== null) {
      window.clearTimeout(unmuteTimerRef.current);
    }
    unmuteTimerRef.current = window.setTimeout(() => {
      clapDetectorRef.current?.setMuted(false);
      voiceDetectorRef.current?.setMuted(false);
    }, 900);
  }, []);

  const captureAndStoreIntruder = useCallback(async (reason: string) => {
    if (!settingsRef.current.intruderSelfieEnabled) return;
    const snap = await captureIntruderSelfie(reason);
    if (snap) {
      await saveIntruderSnapshot(snap);
      setIntruderSnapshots((prev) => [snap, ...prev].slice(0, 15));
    }
  }, []);

  const triggerAlert = useCallback(
    (source: TriggerSource, detail: string, peakLevel?: number, skipHardware = false) => {
      if (activeAlertRef.current) return;

      clapDetectorRef.current?.setMuted(true);
      voiceDetectorRef.current?.setMuted(true);
      setClapTickCount(0);

      const s = settingsRef.current;
      const isSos = source === 'sos' || source === 'collision';
      const isSecurity = source === 'motion' || source === 'charger' || source === 'intruder';
      const alertInfo: ActiveAlertInfo = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        source,
        detail,
        startedAt: Date.now(),
        peakLevel,
      };
      setActiveAlert(alertInfo);

      if (isSecurity) {
        void captureAndStoreIntruder(detail);
      }

      if (screenStrobeTimerRef.current !== null) {
        window.clearInterval(screenStrobeTimerRef.current);
        screenStrobeTimerRef.current = null;
      }

      if (skipHardware) {
        // Native Android foreground service owns audio, max vibration, and rear LED torch
        // to avoid dual sirens and WebView getUserMedia killing CameraManager.setTorchMode.
        setTorchStatus(isSos || s.cameraTorchEnabled ? 'active' : 'off');
        let lit = false;
        setFlashOn(true);
        lit = true;
        screenStrobeTimerRef.current = window.setInterval(() => {
          lit = !lit;
          setFlashOn(lit);
        }, 280);
      } else {
        void alertEngine.startAlert({
          tonePreset: isSos ? 'alert-siren' : s.tonePreset,
          alertMode: isSos || isSecurity ? 'ringtone' : s.alertMode,
          volume: isSos ? 100 : s.volume,
          vibrationEnabled: isSos ? true : s.vibrationEnabled,
          vibrationPattern: isSos ? 'sos' : s.vibrationPattern,
          cameraTorchEnabled: isSos ? true : s.cameraTorchEnabled,
          flashCadence: isSos ? 'sos' : s.flashCadence,
          onTorchStatus: (status) => setTorchStatus(status),
          onFlashTick: (on) => setFlashOn(on),
        });
      }

      if (autoStopTimerRef.current !== null) {
        window.clearTimeout(autoStopTimerRef.current);
      }
      if (!isSos && s.autoStopSeconds > 0) {
        autoStopTimerRef.current = window.setTimeout(() => {
          stopAlert();
        }, s.autoStopSeconds * 1000);
      }
    },
    [stopAlert, captureAndStoreIntruder]
  );

  const triggerAlertRef = useRef(triggerAlert);
  triggerAlertRef.current = triggerAlert;

  // Web DeviceMotion anti-theft alarm listener (with 3-second arming grace period)
  useEffect(() => {
    if (!settings.motionAlarmEnabled) {
      if (motionTimerRef.current !== null) {
        window.clearInterval(motionTimerRef.current);
        motionTimerRef.current = null;
      }
      setMotionCountdown(0);
      return;
    }

    let lastX = 0;
    let lastY = 0;
    let lastZ = 0;
    let hasBase = false;

    const handleMotion = (event: DeviceMotionEvent) => {
      if (activeAlertRef.current) return;
      if (Date.now() < motionArmedAtRef.current) return;
      const acc = event.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      if (!hasBase) {
        lastX = acc.x;
        lastY = acc.y;
        lastZ = acc.z;
        hasBase = true;
        return;
      }
      const dx = Math.abs(acc.x - lastX);
      const dy = Math.abs(acc.y - lastY);
      const dz = Math.abs(acc.z - lastZ);
      const delta = Math.sqrt(dx * dx + dy * dy + dz * dz);
      lastX = lastX * 0.85 + acc.x * 0.15;
      lastY = lastY * 0.85 + acc.y * 0.15;
      lastZ = lastZ * 0.85 + acc.z * 0.15;

      const threshold = 5.2 - (settingsRef.current.motionSensitivity / 100) * 3.8;
      if (delta > threshold) {
        triggerAlertRef.current('motion', 'Phone moved! Anti-theft motion alarm triggered.');
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => {
      window.removeEventListener('devicemotion', handleMotion);
    };
  }, [settings.motionAlarmEnabled]);

  const cancelCollisionCountdown = useCallback(() => {
    if (collisionTimerRef.current !== null) {
      window.clearInterval(collisionTimerRef.current);
      collisionTimerRef.current = null;
    }
    collisionCooldownUntilRef.current = Date.now() + 3000;
    setCollisionCountdown(0);
  }, []);

  const escalateCollisionSos = useCallback(() => {
    if (collisionTimerRef.current !== null) {
      window.clearInterval(collisionTimerRef.current);
      collisionTimerRef.current = null;
    }
    setCollisionCountdown(0);
    if (nativeStatus?.isNativeAndroid) {
      void triggerNativeSosAlert(settingsRef.current);
      triggerAlertRef.current(
        'collision',
        'Car collision impact detected — SOS siren & beacon active.',
        undefined,
        true
      );
      return;
    }
    alertEngine.unlockAudio();
    triggerAlertRef.current(
      'collision',
      'Car collision impact detected — SOS siren & beacon active.'
    );
  }, [nativeStatus?.isNativeAndroid]);

  // Car Collision Detection high-G impact listener (with 15s "Are you OK?" countdown)
  useEffect(() => {
    if (!settings.collisionAlarmEnabled) {
      if (collisionTimerRef.current !== null) {
        window.clearInterval(collisionTimerRef.current);
        collisionTimerRef.current = null;
      }
      setCollisionCountdown(0);
      return;
    }

    const handleImpact = (event: DeviceMotionEvent) => {
      if (activeAlertRef.current || collisionTimerRef.current !== null) return;
      if (Date.now() < collisionCooldownUntilRef.current) return;
      const acc = event.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      const mag = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
      // 1% => ~46 m/s² (~4.7G hard crash), 55% => ~32 m/s² (~3.2G), 100% => ~20 m/s² (~2G)
      const threshold = 46 - (settingsRef.current.collisionSensitivity / 100) * 26;
      if (mag > threshold) {
        try {
          navigator.vibrate?.([220, 150, 220]);
        } catch {
          // Ignore vibrate errors
        }
        let left = 15;
        setCollisionCountdown(left);
        collisionTimerRef.current = window.setInterval(() => {
          left -= 1;
          if (left <= 0) {
            escalateCollisionSos();
          } else {
            setCollisionCountdown(left);
          }
        }, 1000);
      }
    };

    window.addEventListener('devicemotion', handleImpact);
    return () => {
      window.removeEventListener('devicemotion', handleImpact);
    };
  }, [settings.collisionAlarmEnabled, escalateCollisionSos]);

  // Battery Status API watcher (charger unplug alarm + low-battery local GPS snapshot)
  useEffect(() => {
    let mounted = true;
    let battery: BatteryManagerLike | null = null;

    const syncBattery = () => {
      if (!battery || !mounted) return;
      const charging = Boolean(battery.charging);
      const pct = Math.round((battery.level ?? 0) * 100);
      setIsCharging(charging);
      setBatteryPct(pct);

      if (
        prevChargingRef.current === true &&
        charging === false &&
        settingsRef.current.chargerAlarmEnabled &&
        !activeAlertRef.current
      ) {
        triggerAlertRef.current('charger', 'Charger unplugged! Anti-theft alarm triggered.');
      }
      prevChargingRef.current = charging;

      if (
        settingsRef.current.lowBatterySnapshotEnabled &&
        pct > 0 &&
        pct <= 15 &&
        !charging &&
        !lowBatterySavedRef.current &&
        navigator.geolocation
      ) {
        lowBatterySavedRef.current = true;
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const snap: GpsSnapshot = {
              latitude: Number(pos.coords.latitude.toFixed(6)),
              longitude: Number(pos.coords.longitude.toFixed(6)),
              accuracyMeters: Math.round(pos.coords.accuracy || 0),
              capturedAt: Date.now(),
            };
            setGpsSnapshot(snap);
            saveGpsSnapshot(snap);
          },
          () => {},
          { enableHighAccuracy: false, timeout: 8000 }
        );
      } else if (pct > 25) {
        lowBatterySavedRef.current = false;
      }
    };

    void getBatteryManager().then((mgr) => {
      if (!mgr || !mounted) {
        if (nativeStatus?.isNativeAndroid) {
          if (typeof nativeStatus.chargerConnected === 'boolean') {
            setIsCharging(nativeStatus.chargerConnected);
          }
          if (typeof nativeStatus.batteryLevel === 'number' && nativeStatus.batteryLevel >= 0) {
            setBatteryPct(nativeStatus.batteryLevel);
          }
        }
        return;
      }
      battery = mgr;
      syncBattery();
      mgr.addEventListener('chargingchange', syncBattery);
      mgr.addEventListener('levelchange', syncBattery);
    });

    return () => {
      mounted = false;
      if (battery) {
        battery.removeEventListener('chargingchange', syncBattery);
        battery.removeEventListener('levelchange', syncBattery);
      }
    };
  }, [nativeStatus?.isNativeAndroid, nativeStatus?.chargerConnected, nativeStatus?.batteryLevel]);

  // Screen Wake Lock management while armed
  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore
      }
      wakeLockRef.current = null;
    }
    setWakeLockActive(false);
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (!settingsRef.current.keepAwake) return;
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) return;
    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.('release', () => {
        setWakeLockActive(false);
      });
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshNativeStatus();
        if (isArmed) {
          clapDetectorRef.current?.resumeIfSuspended();
          if (settingsRef.current.keepAwake) {
            void acquireWakeLock();
          }
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isArmed, acquireWakeLock, refreshNativeStatus]);

  useEffect(() => {
    if (isArmed) {
      if (settings.keepAwake) {
        void acquireWakeLock();
      } else {
        void releaseWakeLock();
      }
    }
  }, [settings.keepAwake, isArmed, acquireWakeLock, releaseWakeLock]);

  const disarm = useCallback(() => {
    clapDetectorRef.current?.stop();
    clapDetectorRef.current = null;
    voiceDetectorRef.current?.stop();
    voiceDetectorRef.current = null;
    void releaseWakeLock();
    setIsArmed(false);
    setMetrics(null);
    setClapTickCount(0);
    setVoiceStatus('idle');
    setVoiceNote(null);
    setTranscript('');
  }, [releaseWakeLock]);

  const arm = useCallback(async () => {
    setMicError(null);
    setVoiceNote(null);
    setNativeFeedback(null);
    alertEngine.unlockAudio();

    // Prevent microphone conflict on Android when native screen-off guard owns the mic
    if (nativeStatus?.serviceRunning) {
      await stopNativeBackgroundGuard({ micOnly: true });
      await refreshNativeStatus();
    }

    const s = settingsRef.current;
    const detector = new ClapDetector(
      {
        enabled: s.clapEnabled,
        sensitivity: s.clapSensitivity,
        requiredClaps: s.clapCount,
        windowMs: s.clapWindowMs,
      },
      {
        onMetrics: (m) => setMetrics(m),
        onClapTick: (count) => {
          setClapTickCount(count);
          if (clapResetTimerRef.current !== null) {
            window.clearTimeout(clapResetTimerRef.current);
          }
          clapResetTimerRef.current = window.setTimeout(() => {
            setClapTickCount(0);
          }, settingsRef.current.clapWindowMs);
        },
        onClapTrigger: (count, peakLevel) => {
          triggerAlertRef.current(
            'clap',
            `Detected ${count} ${count === 1 ? 'clap' : 'claps'} (${peakLevel}% peak)`,
            peakLevel
          );
        },
        onError: (message) => {
          setMicError(message);
        },
      }
    );

    try {
      await detector.start();
      clapDetectorRef.current = detector;
      setIsArmed(true);

      if (s.voiceEnabled && s.voiceConsentAccepted && !s.strictOfflineMode) {
        const vd = new VoiceDetector(s.voicePhrases, s.voiceLanguage, {
          onTranscript: (text) => setTranscript(text),
          onMatch: (phrase: VoicePhrase, heard: string) => {
            triggerAlertRef.current('voice', `Heard "${phrase.label}" (${heard})`);
          },
          onStatusChange: (status, message) => {
            setVoiceStatus(status);
            setVoiceNote(message ?? null);
          },
        });
        voiceDetectorRef.current = vd;
        vd.start();
      } else {
        setVoiceStatus('idle');
        setVoiceNote(
          s.strictOfflineMode
            ? 'Strict Offline Mode on — audio stays on device.'
            : 'Offline claps active · Voice phrases opt-in.'
        );
      }

      if (s.keepAwake) {
        void acquireWakeLock();
      }
    } catch {
      detector.stop();
      setIsArmed(false);
    }
  }, [acquireWakeLock, nativeStatus?.serviceRunning, refreshNativeStatus]);

  const handleToggleArm = useCallback(() => {
    if (isArmed) {
      disarm();
    } else {
      void arm();
    }
  }, [isArmed, arm, disarm]);

  const handleTestAlert = useCallback(() => {
    alertEngine.unlockAudio();
    triggerAlert('test', 'Manual test of ringtone, vibration, and flash');
  }, [triggerAlert]);

  const handleToggleNativeGuard = useCallback(async () => {
    setNativeFeedback(null);
    setNativeBusy(true);
    try {
      if (nativeStatus?.serviceRunning) {
        await stopNativeBackgroundGuard({ micOnly: true });
        setNativeFeedback('Screen-off clap guard turned off. Anti-theft alarms remain active if enabled.');
      } else {
        // Release WebView microphone first so Android AudioRecord can capture cleanly
        if (isArmed) {
          disarm();
        }
        const ok = await startNativeBackgroundGuard(settingsRef.current);
        if (ok) {
          setNativeFeedback('Screen-off offline clap guard is now running.');
        } else {
          setNativeFeedback('Allow Microphone permission so screen-off clap detection can start.');
        }
      }
      window.setTimeout(() => {
        void refreshNativeStatus();
      }, 250);
    } finally {
      setNativeBusy(false);
    }
  }, [nativeStatus?.serviceRunning, isArmed, disarm, refreshNativeStatus]);

  const handleRequestBatteryExemption = useCallback(async () => {
    setNativeFeedback(null);
    const opened = await requestBatteryOptimizationExemption();
    if (opened) {
      setNativeFeedback('Select "Allow" / "Unrestricted" so Android does not pause PingBack.');
    }
  }, []);

  const handleTestNativeRingtone = useCallback(async () => {
    setNativeFeedback(null);
    const ok = await triggerNativeTestAlert(settingsRef.current);
    if (ok) {
      setNativeFeedback('Ringing your phone’s default tone with vibration and LED torch.');
      window.setTimeout(() => {
        void refreshNativeStatus();
      }, 300);
    }
  }, [refreshNativeStatus]);

  const handleStopNativeAlert = useCallback(async () => {
    await stopNativeAlert();
    window.setTimeout(() => {
      void refreshNativeStatus();
    }, 200);
  }, [refreshNativeStatus]);

  const handleUpdateSettings = useCallback((patch: Partial<PingBackSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleBuiltInPhrase = useCallback((phraseId: string, enabled: boolean) => {
    setSettings((prev) => ({
      ...prev,
      voicePhrases: prev.voicePhrases.map((p) =>
        p.id === phraseId ? { ...p, enabled } : p
      ),
    }));
  }, []);

  const handleRequestVoiceEnable = useCallback((phraseIds?: string[]) => {
    if (settingsRef.current.strictOfflineMode) return;
    if (settingsRef.current.voiceConsentAccepted) {
      setSettings((prev) => ({
        ...prev,
        voiceEnabled: true,
        voicePhrases: phraseIds
          ? prev.voicePhrases.map((p) =>
              phraseIds.includes(p.id) ? { ...p, enabled: true } : p
            )
          : prev.voicePhrases,
      }));
      return;
    }
    setPendingPhraseIds(phraseIds);
    setShowVoiceConsent(true);
  }, []);

  const handleConfirmVoiceConsent = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      voiceConsentAccepted: true,
      voiceEnabled: !prev.strictOfflineMode,
      voicePhrases: pendingPhraseIds
        ? prev.voicePhrases.map((p) =>
            pendingPhraseIds.includes(p.id) ? { ...p, enabled: true } : p
          )
        : prev.voicePhrases,
    }));
    setPendingPhraseIds(undefined);
    setShowVoiceConsent(false);
  }, [pendingPhraseIds]);

  const handleApplyGeminiPreset = useCallback((preset: GeminiPresetSuggestion) => {
    setSettings((prev) => ({
      ...prev,
      clapSensitivity: preset.clapSensitivity,
      clapCount: preset.clapCount,
      clapWindowMs: preset.clapWindowMs,
      alertMode: preset.alertMode,
      tonePreset: preset.tonePreset,
      vibrationPattern: preset.vibrationPattern,
      flashCadence: preset.flashCadence,
      volume: preset.volume,
      autoStopSeconds: preset.autoStopSeconds,
    }));
  }, []);

  const handleSaveGpsSnapshot = useCallback((snapshot: GpsSnapshot) => {
    setGpsSnapshot(snapshot);
    saveGpsSnapshot(snapshot);
  }, []);

  const handleClearGpsSnapshot = useCallback(() => {
    setGpsSnapshot(null);
    clearGpsSnapshot();
  }, []);

  const handleSetPinVerifier = useCallback((verifier: PinVerifier) => {
    setPinVerifier(verifier);
    savePinVerifier(verifier);
    setVaultUnlocked(true);
  }, []);

  const handleRemovePinVerifier = useCallback(() => {
    setPinVerifier(null);
    clearPinVerifier();
    setSettings((prev) => ({ ...prev, requirePinToStopAlert: false }));
    setVaultUnlocked(false);
  }, []);

  const handleSetDuressPinVerifier = useCallback((verifier: PinVerifier) => {
    setDuressPinVerifier(verifier);
    saveDuressPinVerifier(verifier);
  }, []);

  const handleRemoveDuressPinVerifier = useCallback(() => {
    setDuressPinVerifier(null);
    clearDuressPinVerifier();
  }, []);

  const handleToggleCollisionAlarm = useCallback(async (enabled: boolean) => {
    setSecurityNote(null);
    if (!enabled) {
      cancelCollisionCountdown();
      setSettings((prev) => ({ ...prev, collisionAlarmEnabled: false }));
      return;
    }
    const granted = await requestMotionPermission();
    if (!granted) {
      setSecurityNote('Motion sensor permission was denied.');
      return;
    }
    collisionCooldownUntilRef.current = Date.now() + 2000;
    setSettings((prev) => ({ ...prev, collisionAlarmEnabled: true }));
    setSecurityNote('Car collision detection active. Hard impacts start a 15s safety countdown.');
  }, [cancelCollisionCountdown]);

  const handleDuressTriggered = useCallback(
    (context: string) => {
      // Quietly log event, capture local selfie (if permitted/enabled), and snapshot local GPS
      const entry: HistoryEntry = {
        id: `duress-${Date.now()}`,
        source: 'duress',
        detail: context,
        timestamp: Date.now(),
        durationSec: 1,
      };
      setHistory((prev) => [entry, ...prev].slice(0, 50));
      void captureAndStoreIntruder(context);
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const snap: GpsSnapshot = {
              latitude: Number(pos.coords.latitude.toFixed(6)),
              longitude: Number(pos.coords.longitude.toFixed(6)),
              accuracyMeters: Math.round(pos.coords.accuracy || 0),
              capturedAt: Date.now(),
            };
            setGpsSnapshot(snap);
            saveGpsSnapshot(snap);
          },
          () => {},
          { enableHighAccuracy: false, timeout: 6000 }
        );
      }
    },
    [captureAndStoreIntruder]
  );

  const handleToggleMotionAlarm = useCallback(async (enabled: boolean) => {
    setSecurityNote(null);
    if (!enabled) {
      if (motionTimerRef.current !== null) {
        window.clearInterval(motionTimerRef.current);
        motionTimerRef.current = null;
      }
      setMotionCountdown(0);
      setSettings((prev) => ({ ...prev, motionAlarmEnabled: false }));
      return;
    }

    const granted = await requestMotionPermission();
    if (!granted) {
      setSecurityNote('Motion sensor permission was denied.');
      return;
    }

    setSettings((prev) => ({ ...prev, motionAlarmEnabled: true }));
    motionArmedAtRef.current = Date.now() + 3000;
    setMotionCountdown(3);
    if (motionTimerRef.current !== null) window.clearInterval(motionTimerRef.current);
    let left = 3;
    motionTimerRef.current = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        if (motionTimerRef.current !== null) {
          window.clearInterval(motionTimerRef.current);
          motionTimerRef.current = null;
        }
        setMotionCountdown(0);
        setSecurityNote('Motion alarm armed. Moving the phone will sound the siren.');
      } else {
        setMotionCountdown(left);
      }
    }, 1000);
  }, []);

  const handleTriggerSos = useCallback(() => {
    if (nativeStatus?.isNativeAndroid) {
      void triggerNativeSosAlert(settingsRef.current);
      triggerAlert('sos', 'SOS panic siren, Morse torch & vibration active.', undefined, true);
      return;
    }
    alertEngine.unlockAudio();
    triggerAlert('sos', 'SOS panic siren, Morse torch & vibration active.');
  }, [triggerAlert, nativeStatus?.isNativeAndroid]);

  const handleTestSelfie = useCallback(async () => {
    setSecurityNote('Capturing local front-camera test photo...');
    const snap = await captureIntruderSelfie('Local camera selfie test');
    if (!snap) {
      setSecurityNote('Camera permission denied or front camera unavailable.');
      return;
    }
    await saveIntruderSnapshot(snap);
    setIntruderSnapshots((prev) => [snap, ...prev].slice(0, 15));
    setSecurityNote('Test selfie saved locally on this device.');
  }, []);

  const handleWrongPinAttempt = useCallback(
    (attempts: number) => {
      if (attempts >= 3) {
        void captureAndStoreIntruder(`3 failed PIN attempts (${new Date().toLocaleTimeString()})`);
      }
    },
    [captureAndStoreIntruder]
  );

  const handleDeleteSnapshot = useCallback(async (id: string) => {
    await deleteIntruderSnapshot(id);
    setIntruderSnapshots((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleClearSnapshots = useCallback(async () => {
    await clearIntruderSnapshots();
    setIntruderSnapshots([]);
  }, []);

  const stopLiveTracking = useCallback(() => {
    if (geoWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current);
      geoWatchIdRef.current = null;
    }
    setLiveTracking(false);
  }, []);

  const handleToggleLiveTracking = useCallback(() => {
    setLiveGpsNote(null);
    if (geoWatchIdRef.current !== null) {
      stopLiveTracking();
      setLiveGpsNote('Live watch paused. Last location remains saved locally.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLiveGpsNote('Location is not supported in this browser.');
      return;
    }
    setLivePointsCount(0);
    setLiveTracking(true);
    geoWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const snap: GpsSnapshot = {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy || 0),
          capturedAt: Date.now(),
        };
        setGpsSnapshot(snap);
        saveGpsSnapshot(snap);
        setLivePointsCount((n) => n + 1);
      },
      (err) => {
        stopLiveTracking();
        setLiveGpsNote(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied.'
            : 'Could not read GPS signal right now.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
    );
  }, [stopLiveTracking]);

  const handleStopAudioRecording = useCallback(() => {
    stopAudioClipRef.current?.();
    stopAudioClipRef.current = null;
    if (audioTimerRef.current !== null) {
      window.clearInterval(audioTimerRef.current);
      audioTimerRef.current = null;
    }
  }, []);

  const handleStartAudioRecording = useCallback(async () => {
    if (recordingAudio) return;
    setAudioNote(null);
    if (isArmed) {
      disarm();
    }
    if (nativeStatus?.serviceRunning) {
      await stopNativeBackgroundGuard({ micOnly: true });
      await refreshNativeStatus();
    }
    const { promise, stopEarly } = recordLocalAudioClip(
      15000,
      'Emergency audio clip'
    );
    stopAudioClipRef.current = stopEarly;
    setRecordingAudio(true);
    setRecordingSeconds(0);
    if (audioTimerRef.current !== null) window.clearInterval(audioTimerRef.current);
    audioTimerRef.current = window.setInterval(() => {
      setRecordingSeconds((s) => Math.min(15, s + 1));
    }, 1000);

    void promise.then(async (clip) => {
      if (audioTimerRef.current !== null) {
        window.clearInterval(audioTimerRef.current);
        audioTimerRef.current = null;
      }
      stopAudioClipRef.current = null;
      setRecordingAudio(false);
      setRecordingSeconds(0);
      if (!clip) {
        setAudioNote('Microphone permission denied or audio recording unavailable.');
        return;
      }
      await saveEvidenceClip(clip);
      setEvidenceClips((prev) => [clip, ...prev].slice(0, 10));
      setAudioNote(`Saved ${clip.durationSec}s clip locally on this device.`);
    });
  }, [recordingAudio, isArmed, disarm, nativeStatus?.serviceRunning, refreshNativeStatus]);

  const handleDeleteEvidenceClip = useCallback(async (id: string) => {
    await deleteEvidenceClip(id);
    setEvidenceClips((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const handleClearEvidenceClips = useCallback(async () => {
    await clearEvidenceClips();
    setEvidenceClips([]);
  }, []);

  const handleWipeAllData = useCallback(async () => {
    stopAlert();
    disarm();
    stopLiveTracking();
    handleStopAudioRecording();
    if (motionTimerRef.current !== null) {
      window.clearInterval(motionTimerRef.current);
      motionTimerRef.current = null;
    }
    if (collisionTimerRef.current !== null) {
      window.clearInterval(collisionTimerRef.current);
      collisionTimerRef.current = null;
    }
    setMotionCountdown(0);
    setCollisionCountdown(0);
    setLivePointsCount(0);
    setLiveGpsNote(null);
    setAudioNote(null);
    setSecurityNote(null);
    await stopNativeBackgroundGuard();
    await wipeAllLocalData();
    clearDeviceIdentity();
    clearDuressPinVerifier();
    setSettings(DEFAULT_SETTINGS);
    setDeviceIdentity(DEFAULT_DEVICE_IDENTITY);
    setHistory([]);
    setRecoveryCard(DEFAULT_RECOVERY_CARD);
    setGpsSnapshot(null);
    setChecklist(DEFAULT_FIND_CHECKLIST);
    setPinVerifier(null);
    setDuressPinVerifier(null);
    setVaultUnlocked(false);
    setIntruderSnapshots([]);
    setEvidenceClips([]);
    setFakePowerOffActive(false);
    setFakeAirplaneActive(false);
    void refreshNativeStatus();
  }, [disarm, stopAlert, stopLiveTracking, handleStopAudioRecording, refreshNativeStatus]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clapDetectorRef.current?.stop();
      voiceDetectorRef.current?.stop();
      alertEngine.stopAlert();
      stopAudioClipRef.current?.();
      if (geoWatchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
      }
      if (audioTimerRef.current !== null) window.clearInterval(audioTimerRef.current);
      if (autoStopTimerRef.current !== null) window.clearTimeout(autoStopTimerRef.current);
      if (unmuteTimerRef.current !== null) window.clearTimeout(unmuteTimerRef.current);
      if (clapResetTimerRef.current !== null) window.clearTimeout(clapResetTimerRef.current);
      if (nativeSyncTimerRef.current !== null) window.clearTimeout(nativeSyncTimerRef.current);
      if (screenStrobeTimerRef.current !== null) window.clearInterval(screenStrobeTimerRef.current);
      if (motionTimerRef.current !== null) window.clearInterval(motionTimerRef.current);
      if (collisionTimerRef.current !== null) window.clearInterval(collisionTimerRef.current);
      void wakeLockRef.current?.release().catch(() => {});
    };
  }, []);

  const privacySummary = settings.strictOfflineMode
    ? 'Strict offline mode'
    : canUseVoice
      ? 'Claps offline · Voice opt-in'
      : 'Audio 100% on-device';

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#111318] transition-colors dark:bg-[#0D0F13] dark:text-[#F3F4F6]">
      {/* Top Bar: 3 clean zones on desktop, compact 48px on mobile */}
      <header className="sticky top-0 z-30 border-b border-[#E4E7EC] bg-white/90 pt-safe px-safe backdrop-blur-md dark:border-[#222731] dark:bg-[#11141B]/90">
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 md:h-16">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('monitor')}
            className="font-display text-lg font-bold tracking-tight text-[#111318] whitespace-nowrap shrink-0 dark:text-white"
          >
            PingBack
          </button>

          {/* Zone 2: Desktop single-line nav links */}
          <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#111318] dark:text-white'
                      : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute right-0 -bottom-[19px] left-0 h-0.5 bg-[#E54823]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <button
            type="button"
            onClick={handleToggleArm}
            className={`inline-flex min-h-[36px] items-center justify-center rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 md:min-h-[40px] md:text-sm ${
              isArmed
                ? 'bg-[#E54823] text-white hover:bg-[#CC3D1C]'
                : 'bg-[#111318] text-white hover:bg-[#232833] dark:bg-white dark:text-[#111318] dark:hover:bg-[#E5E7EB]'
            }`}
          >
            {isArmed ? 'Stop Listening' : 'Start Listening'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pt-4 pb-24 sm:px-6 sm:pt-6 md:pb-12">
        <OfflineBanner />

        {/* Secondary workspace toolbar */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            <span>
              {nativeStatus?.serviceRunning
                ? 'Screen-off guard active'
                : isArmed
                  ? 'Microphone armed'
                  : 'Microphone idle'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{privacySummary}</span>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} mode`}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] bg-white px-3 text-xs font-medium text-[#111318] transition-colors hover:bg-[#F5F6F8] whitespace-nowrap shrink-0 dark:border-[#2C313B] dark:bg-[#1C2029] dark:text-[#F3F4F6] dark:hover:bg-[#252A36]"
            >
              {settings.theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Night</span>
                </>
              )}
            </button>
          </div>
        </div>

        {activeTab === 'monitor' && (
          <MonitorView
            settings={settings}
            isArmed={isArmed}
            micError={micError}
            voiceStatus={voiceStatus}
            voiceNote={voiceNote}
            transcript={transcript}
            metrics={metrics}
            clapTickCount={clapTickCount}
            wakeLockActive={wakeLockActive}
            nativeStatus={nativeStatus}
            nativeBusy={nativeBusy}
            nativeFeedback={nativeFeedback}
            onToggleArm={handleToggleArm}
            onTestAlert={handleTestAlert}
            onToggleNativeGuard={handleToggleNativeGuard}
            onRequestBatteryExemption={handleRequestBatteryExemption}
            onTestNativeRingtone={handleTestNativeRingtone}
            onStopNativeAlert={handleStopNativeAlert}
            onUpdateSettings={handleUpdateSettings}
            onRequestVoiceEnable={handleRequestVoiceEnable}
            onToggleBuiltInPhrase={handleToggleBuiltInPhrase}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'triggers' && (
          <TriggersView
            settings={settings}
            isArmed={isArmed}
            metrics={metrics}
            speechSupported={capabilities.speechSupported}
            transcript={transcript}
            onToggleArm={handleToggleArm}
            onUpdateSettings={handleUpdateSettings}
            onRequestVoiceEnable={handleRequestVoiceEnable}
          />
        )}

        {activeTab === 'alert' && (
          <AlertView
            settings={settings}
            capabilities={capabilities}
            onUpdateSettings={handleUpdateSettings}
            onTestAlert={handleTestAlert}
          />
        )}

        {activeTab === 'find' && (
          <FindPrivacyView
            settings={settings}
            deviceIdentity={deviceIdentity}
            recoveryCard={recoveryCard}
            gpsSnapshot={gpsSnapshot}
            checklist={checklist}
            pinVerifier={pinVerifier}
            duressPinVerifier={duressPinVerifier}
            vaultUnlocked={vaultUnlocked}
            motionSupported={motionSupported}
            motionCountdown={motionCountdown}
            chargerSupported={chargerSupported}
            isCharging={isCharging}
            batteryPct={batteryPct}
            intruderSnapshots={intruderSnapshots}
            evidenceClips={evidenceClips}
            liveTracking={liveTracking}
            livePointsCount={livePointsCount}
            liveGpsNote={liveGpsNote}
            recordingAudio={recordingAudio}
            recordingSeconds={recordingSeconds}
            audioNote={audioNote}
            securityNote={securityNote}
            nativeStatus={nativeStatus}
            onRefreshNativeStatus={refreshNativeStatus}
            onRequestBatteryExemption={handleRequestBatteryExemption}
            onUnlockVault={() => setVaultUnlocked(true)}
            onLockVault={() => setVaultUnlocked(false)}
            onUpdateSettings={handleUpdateSettings}
            onUpdateDeviceIdentity={setDeviceIdentity}
            onToggleMotionAlarm={(val) => void handleToggleMotionAlarm(val)}
            onToggleCollisionAlarm={(val) => void handleToggleCollisionAlarm(val)}
            onToggleLiveTracking={handleToggleLiveTracking}
            onStartAudioRecording={() => void handleStartAudioRecording()}
            onStopAudioRecording={handleStopAudioRecording}
            onDeleteEvidenceClip={(id) => void handleDeleteEvidenceClip(id)}
            onClearEvidenceClips={() => void handleClearEvidenceClips()}
            onTriggerSos={handleTriggerSos}
            onTriggerTestBeacon={handleTestAlert}
            onTestSelfie={() => void handleTestSelfie()}
            onEnterFakePowerOff={() => setFakePowerOffActive(true)}
            onEnterFakeAirplane={() => setFakeAirplaneActive(true)}
            onDuressTriggered={handleDuressTriggered}
            onDeleteSnapshot={(id) => void handleDeleteSnapshot(id)}
            onClearSnapshots={() => void handleClearSnapshots()}
            onUpdateRecoveryCard={setRecoveryCard}
            onSaveGpsSnapshot={handleSaveGpsSnapshot}
            onClearGpsSnapshot={handleClearGpsSnapshot}
            onUpdateChecklist={setChecklist}
            onSetPinVerifier={handleSetPinVerifier}
            onRemovePinVerifier={handleRemovePinVerifier}
            onSetDuressPinVerifier={handleSetDuressPinVerifier}
            onRemoveDuressPinVerifier={handleRemoveDuressPinVerifier}
            onApplyGeminiPreset={handleApplyGeminiPreset}
            onWipeAllData={handleWipeAllData}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            history={history}
            onClearHistory={() => setHistory([])}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (56px height; top 48px + bottom 56px = 104px, well under 15% cap) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#E4E7EC] bg-white/95 backdrop-blur-md pb-safe dark:border-[#222731] dark:bg-[#11141B]/95 md:hidden"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-[#E54823]'
                    : 'text-[#6B7280] dark:text-[#9CA3AF]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Voice opt-in consent dialog */}
      {showVoiceConsent && (
        <VoiceConsentModal
          onConfirm={handleConfirmVoiceConsent}
          onCancel={() => {
            setShowVoiceConsent(false);
            setPendingPhraseIds(undefined);
          }}
        />
      )}

      {/* Decoy Power-Off Screen */}
      {fakePowerOffActive && (
        <FakePowerOffOverlay
          pinVerifier={pinVerifier}
          duressPinVerifier={duressPinVerifier}
          onExit={() => setFakePowerOffActive(false)}
          onDuressTriggered={handleDuressTriggered}
          onWrongPin={handleWrongPinAttempt}
        />
      )}

      {/* Decoy Airplane Mode Screen */}
      {fakeAirplaneActive && (
        <FakeAirplaneOverlay
          pinVerifier={pinVerifier}
          duressPinVerifier={duressPinVerifier}
          onExit={() => setFakeAirplaneActive(false)}
          onDuressTriggered={handleDuressTriggered}
          onWrongPin={handleWrongPinAttempt}
        />
      )}

      {/* Car Collision Detection 15s Safety Countdown */}
      {collisionCountdown > 0 && (
        <CollisionCountdownOverlay
          secondsLeft={collisionCountdown}
          onCancel={cancelCollisionCountdown}
          onTriggerNow={escalateCollisionSos}
        />
      )}

      {/* Full-screen Alert Overlay */}
      {activeAlert && (
        <AlertOverlay
          alert={activeAlert}
          flashOn={flashOn}
          screenFlashEnabled={settings.screenFlashEnabled}
          torchStatus={torchStatus}
          vibrationEnabled={
            activeAlert.source === 'sos' || activeAlert.source === 'collision'
              ? true
              : settings.vibrationEnabled
          }
          autoStopSeconds={
            activeAlert.source === 'sos' || activeAlert.source === 'collision'
              ? 0
              : settings.autoStopSeconds
          }
          recoveryCard={recoveryCard}
          pinVerifier={pinVerifier}
          duressPinVerifier={duressPinVerifier}
          requirePinToStop={settings.requirePinToStopAlert}
          emergencyContact={settings.trustedContacts[0]?.phone || settings.emergencyContact}
          onDuressTriggered={handleDuressTriggered}
          onWrongPin={handleWrongPinAttempt}
          onStop={stopAlert}
        />
      )}
    </div>
  );
}
