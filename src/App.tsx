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
  clearGpsSnapshot,
  clearPinVerifier,
  loadFindChecklist,
  loadGpsSnapshot,
  loadHistory,
  loadPinVerifier,
  loadRecoveryCard,
  loadSettings,
  saveFindChecklist,
  saveGpsSnapshot,
  saveHistory,
  savePinVerifier,
  saveRecoveryCard,
  saveSettings,
  wipeAllLocalData,
} from './lib/storage';
import { VoiceDetector } from './lib/voiceDetector';
import {
  ActiveAlertInfo,
  DEFAULT_FIND_CHECKLIST,
  DEFAULT_RECOVERY_CARD,
  DEFAULT_SETTINGS,
  FindChecklistState,
  GeminiPresetSuggestion,
  GpsSnapshot,
  HistoryEntry,
  NavTab,
  PinVerifier,
  PingBackSettings,
  RecoveryCard,
  TriggerSource,
  VoicePhrase,
} from './types';
import { AlertOverlay } from './components/AlertOverlay';
import { AlertView } from './components/AlertView';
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
  { id: 'find', label: 'Find', icon: Shield },
  { id: 'history', label: 'History', icon: Clock },
];

export default function App() {
  const [settings, setSettings] = useState<PingBackSettings>(() => loadSettings());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [recoveryCard, setRecoveryCard] = useState<RecoveryCard>(() => loadRecoveryCard());
  const [gpsSnapshot, setGpsSnapshot] = useState<GpsSnapshot | null>(() => loadGpsSnapshot());
  const [checklist, setChecklist] = useState<FindChecklistState>(() => loadFindChecklist());
  const [pinVerifier, setPinVerifier] = useState<PinVerifier | null>(() => loadPinVerifier());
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

  const capabilities = useMemo(() => detectCapabilities(), []);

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
    alertEngine.stopAlert();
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

  const triggerAlert = useCallback(
    (source: TriggerSource, detail: string, peakLevel?: number) => {
      if (activeAlertRef.current) return;

      clapDetectorRef.current?.setMuted(true);
      voiceDetectorRef.current?.setMuted(true);
      setClapTickCount(0);

      const s = settingsRef.current;
      const alertInfo: ActiveAlertInfo = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        source,
        detail,
        startedAt: Date.now(),
        peakLevel,
      };
      setActiveAlert(alertInfo);

      void alertEngine.startAlert({
        tonePreset: s.tonePreset,
        alertMode: s.alertMode,
        volume: s.volume,
        vibrationEnabled: s.vibrationEnabled,
        vibrationPattern: s.vibrationPattern,
        cameraTorchEnabled: s.cameraTorchEnabled,
        flashCadence: s.flashCadence,
        onTorchStatus: (status) => setTorchStatus(status),
        onFlashTick: (on) => setFlashOn(on),
      });

      if (autoStopTimerRef.current !== null) {
        window.clearTimeout(autoStopTimerRef.current);
      }
      if (s.autoStopSeconds > 0) {
        autoStopTimerRef.current = window.setTimeout(() => {
          stopAlert();
        }, s.autoStopSeconds * 1000);
      }
    },
    [stopAlert]
  );

  const triggerAlertRef = useRef(triggerAlert);
  triggerAlertRef.current = triggerAlert;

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
      if (document.visibilityState === 'visible' && isArmed && settingsRef.current.keepAwake) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isArmed, acquireWakeLock]);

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
    alertEngine.unlockAudio();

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
  }, [acquireWakeLock]);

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

  const handleWipeAllData = useCallback(async () => {
    stopAlert();
    disarm();
    await wipeAllLocalData();
    setSettings(DEFAULT_SETTINGS);
    setHistory([]);
    setRecoveryCard(DEFAULT_RECOVERY_CARD);
    setGpsSnapshot(null);
    setChecklist(DEFAULT_FIND_CHECKLIST);
    setPinVerifier(null);
    setVaultUnlocked(false);
  }, [disarm, stopAlert]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clapDetectorRef.current?.stop();
      voiceDetectorRef.current?.stop();
      alertEngine.stopAlert();
      if (autoStopTimerRef.current !== null) window.clearTimeout(autoStopTimerRef.current);
      if (unmuteTimerRef.current !== null) window.clearTimeout(unmuteTimerRef.current);
      if (clapResetTimerRef.current !== null) window.clearTimeout(clapResetTimerRef.current);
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
            <span>{isArmed ? 'Microphone armed' : 'Microphone idle'}</span>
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
            onToggleArm={handleToggleArm}
            onTestAlert={handleTestAlert}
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
            recoveryCard={recoveryCard}
            gpsSnapshot={gpsSnapshot}
            checklist={checklist}
            pinVerifier={pinVerifier}
            vaultUnlocked={vaultUnlocked}
            onUnlockVault={() => setVaultUnlocked(true)}
            onLockVault={() => setVaultUnlocked(false)}
            onUpdateSettings={handleUpdateSettings}
            onUpdateRecoveryCard={setRecoveryCard}
            onSaveGpsSnapshot={handleSaveGpsSnapshot}
            onClearGpsSnapshot={handleClearGpsSnapshot}
            onUpdateChecklist={setChecklist}
            onSetPinVerifier={handleSetPinVerifier}
            onRemovePinVerifier={handleRemovePinVerifier}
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

      {/* Full-screen Alert Overlay */}
      {activeAlert && (
        <AlertOverlay
          alert={activeAlert}
          flashOn={flashOn}
          screenFlashEnabled={settings.screenFlashEnabled}
          torchStatus={torchStatus}
          vibrationEnabled={settings.vibrationEnabled}
          autoStopSeconds={settings.autoStopSeconds}
          recoveryCard={recoveryCard}
          pinVerifier={pinVerifier}
          requirePinToStop={settings.requirePinToStopAlert}
          onStop={stopAlert}
        />
      )}
    </div>
  );
}
