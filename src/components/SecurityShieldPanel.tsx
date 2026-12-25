import React, { useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  Camera,
  Car,
  ExternalLink,
  PhoneCall,
  Plane,
  Plus,
  Power,
  Share2,
  ShieldAlert,
  Siren,
  Trash2,
  UserPlus,
  Vibrate,
} from 'lucide-react';
import { buildSosShareText } from '../lib/imeiUtils';
import {
  DeviceIdentity,
  GpsSnapshot,
  IntruderSnapshot,
  PingBackSettings,
  TrustedContact,
} from '../types';
import { ToggleSwitch } from './ToggleSwitch';

interface SecurityShieldPanelProps {
  settings: PingBackSettings;
  deviceIdentity: DeviceIdentity;
  motionSupported: boolean;
  motionCountdown: number;
  chargerSupported: boolean;
  isCharging: boolean | null;
  batteryPct: number | null;
  gpsSnapshot: GpsSnapshot | null;
  intruderSnapshots: IntruderSnapshot[];
  securityNote: string | null;
  hasPinLock?: boolean;
  hasDuressPin?: boolean;
  onUpdateSettings: (patch: Partial<PingBackSettings>) => void;
  onToggleMotionAlarm: (enabled: boolean) => void;
  onToggleCollisionAlarm: (enabled: boolean) => void;
  onTriggerSos: () => void;
  onTestSelfie?: () => void;
  onEnterFakePowerOff: () => void;
  onEnterFakeAirplane: () => void;
  onDeleteSnapshot: (id: string) => void;
  onClearSnapshots: () => void;
}

export const SecurityShieldPanel: React.FC<SecurityShieldPanelProps> = ({
  settings,
  deviceIdentity,
  motionSupported,
  motionCountdown,
  chargerSupported,
  isCharging,
  batteryPct,
  gpsSnapshot,
  intruderSnapshots,
  securityNote,
  hasPinLock = false,
  hasDuressPin = false,
  onUpdateSettings,
  onToggleMotionAlarm,
  onToggleCollisionAlarm,
  onTriggerSos,
  onTestSelfie,
  onEnterFakePowerOff,
  onEnterFakeAirplane,
  onDeleteSnapshot,
  onClearSnapshots,
}) => {
  const [sosConfirm, setSosConfirm] = useState(false);
  const sosTimerRef = useRef<number | null>(null);

  // Trusted contact composer state
  const [addingContact, setAddingContact] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRelation, setNewRelation] = useState('');
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (sosTimerRef.current !== null) window.clearTimeout(sosTimerRef.current);
    };
  }, []);

  const handleSosPress = () => {
    if (!sosConfirm) {
      setSosConfirm(true);
      if (sosTimerRef.current !== null) window.clearTimeout(sosTimerRef.current);
      sosTimerRef.current = window.setTimeout(() => {
        setSosConfirm(false);
      }, 3500);
      return;
    }
    if (sosTimerRef.current !== null) {
      window.clearTimeout(sosTimerRef.current);
      sosTimerRef.current = null;
    }
    setSosConfirm(false);
    onTriggerSos();
  };

  const contacts = settings.trustedContacts;
  const primaryPhone = (contacts[0]?.phone || settings.emergencyContact).replace(/[^+\d]/g, '');
  const shareText = buildSosShareText(settings.sosMessage, gpsSnapshot, deviceIdentity);
  const encodedShareText = encodeURIComponent(shareText);

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPhone = newPhone.trim();
    if (!trimmedPhone || contacts.length >= 5) return;
    const entry: TrustedContact = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: newName.trim() || 'Trusted Contact',
      phone: trimmedPhone.slice(0, 24),
      relation: newRelation.trim().slice(0, 24),
    };
    const next = [...contacts, entry];
    onUpdateSettings({
      trustedContacts: next,
      emergencyContact: next[0]?.phone ?? '',
    });
    setNewName('');
    setNewPhone('');
    setNewRelation('');
    setAddingContact(false);
  };

  const handleRemoveContact = (id: string) => {
    const next = contacts.filter((c) => c.id !== id);
    onUpdateSettings({
      trustedContacts: next,
      emergencyContact: next[0]?.phone ?? '',
    });
  };

  const handleShareSosAll = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'PingBack Emergency SOS',
          text: shareText,
        });
        setShareNote('SOS details shared.');
        window.setTimeout(() => setShareNote(null), 2500);
        return;
      } catch {
        // User cancelled or share unsupported — fall through to copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setShareNote('SOS message with GPS & IMEI copied.');
      window.setTimeout(() => setShareNote(null), 2500);
    } catch {
      setShareNote('Could not copy automatically.');
    }
  };

  return (
    <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            <ShieldAlert className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
            <span>Anti-theft &amp; emergency shield</span>
          </div>
          <h2 className="font-display mt-1.5 text-xl font-semibold text-[#111318] dark:text-white">
            Security Suite
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#5A6270] dark:text-[#9CA3AF]">
            On-device safety protections with zero uploads: anti-pickpocket motion alarm, car collision SOS, charger unplug siren, fake shutdown &amp; fake airplane mode decoys, trusted contacts circle, and local intruder selfies.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSosPress}
          className={`inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap ${
            sosConfirm
              ? 'bg-[#9C2A10] ring-2 ring-[#E54823] ring-offset-2 dark:ring-offset-[#161920]'
              : 'bg-[#C63614] hover:bg-[#A62B0F]'
          }`}
        >
          <Siren className="h-4 w-4" aria-hidden="true" />
          <span>{sosConfirm ? 'Tap Again to Fire SOS' : 'SOS Panic Beacon'}</span>
        </button>
      </div>

      {securityNote && (
        <p className="mt-4 rounded-xl bg-[#FFF4F1] px-4 py-2.5 text-xs font-medium text-[#9C2A10] dark:bg-[#2A1410] dark:text-[#FCA997]">
          {securityNote}
        </p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Active anti-theft & safety sensors */}
        <div className="divide-y divide-[#ECEEF2] dark:divide-[#242934]">
          {/* Anti-Pickpocket / Motion Alarm */}
          <div className="pb-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Vibrate className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Don&apos;t Touch / Motion Alarm
                  </p>
                </div>
                <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  {motionCountdown > 0
                    ? `Arming in ${motionCountdown}s — place your phone down now.`
                    : motionSupported
                      ? 'Sounds loud siren, max vibration, and LED flash if someone moves or snatches your phone.'
                      : 'Motion sensors are unavailable on this device.'}
                </p>
              </div>
              <ToggleSwitch
                checked={settings.motionAlarmEnabled}
                disabled={!motionSupported}
                onChange={onToggleMotionAlarm}
                label="Toggle motion anti-theft alarm"
              />
            </div>

            {settings.motionAlarmEnabled && (
              <div className="mt-3">
                <div className="flex items-baseline justify-between">
                  <label
                    htmlFor="motion-sens"
                    className="text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]"
                  >
                    Motion sensitivity
                  </label>
                  <span className="font-mono text-xs tabular-nums text-[#5A6270] dark:text-[#9CA3AF]">
                    {settings.motionSensitivity}%
                  </span>
                </div>
                <input
                  id="motion-sens"
                  type="range"
                  min={1}
                  max={100}
                  value={settings.motionSensitivity}
                  onChange={(e) => onUpdateSettings({ motionSensitivity: Number(e.target.value) })}
                  style={{
                    background: `linear-gradient(to right, #E54823 ${settings.motionSensitivity}%, ${settings.theme === 'dark' ? '#2A303C' : '#DCE0E6'} ${settings.motionSensitivity}%)`,
                  }}
                  className="ping-slider mt-2 w-full cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Car Collision Detection */}
          <div className="py-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Car className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Car Collision Detection
                  </p>
                </div>
                <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  {motionSupported
                    ? 'Watches for sudden high-G impacts and opens a 15s "Are you OK?" countdown before firing SOS.'
                    : 'Motion sensors are unavailable on this device.'}
                </p>
              </div>
              <ToggleSwitch
                checked={settings.collisionAlarmEnabled}
                disabled={!motionSupported}
                onChange={onToggleCollisionAlarm}
                label="Toggle car collision detection"
              />
            </div>

            {settings.collisionAlarmEnabled && (
              <div className="mt-3">
                <div className="flex items-baseline justify-between">
                  <label
                    htmlFor="collision-sens"
                    className="text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]"
                  >
                    Impact sensitivity
                  </label>
                  <span className="font-mono text-xs tabular-nums text-[#5A6270] dark:text-[#9CA3AF]">
                    {settings.collisionSensitivity}%
                  </span>
                </div>
                <input
                  id="collision-sens"
                  type="range"
                  min={1}
                  max={100}
                  value={settings.collisionSensitivity}
                  onChange={(e) =>
                    onUpdateSettings({ collisionSensitivity: Number(e.target.value) })
                  }
                  style={{
                    background: `linear-gradient(to right, #E54823 ${settings.collisionSensitivity}%, ${settings.theme === 'dark' ? '#2A303C' : '#DCE0E6'} ${settings.collisionSensitivity}%)`,
                  }}
                  className="ping-slider mt-2 w-full cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Charger Unplug Alarm */}
          <div className="flex items-start justify-between gap-4 py-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <BatteryCharging className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                <p className="text-sm font-medium text-[#111318] dark:text-white">
                  Charger Unplug Alarm
                </p>
              </div>
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                {chargerSupported
                  ? isCharging === true
                    ? `Plugged in${batteryPct !== null ? ` (${batteryPct}%)` : ''} — alarm fires immediately if unplugged.`
                    : isCharging === false
                      ? `On battery${batteryPct !== null ? ` (${batteryPct}%)` : ''} — plug in to arm.`
                      : 'Fires alarm immediately if charging cable is disconnected.'
                  : 'Available on Android Chrome and PingBack APK.'}
              </p>
            </div>
            <ToggleSwitch
              checked={settings.chargerAlarmEnabled}
              onChange={(val) => onUpdateSettings({ chargerAlarmEnabled: val })}
              label="Toggle charger unplug alarm"
            />
          </div>

          {/* Low-battery local snapshot */}
          <div className="flex items-start justify-between gap-4 py-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#111318] dark:text-white">
                Low-battery GPS auto-save
              </p>
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                Automatically saves your last coordinates locally on-device when battery drops below 15%.
              </p>
            </div>
            <ToggleSwitch
              checked={settings.lowBatterySnapshotEnabled}
              onChange={(val) => onUpdateSettings({ lowBatterySnapshotEnabled: val })}
              label="Toggle low battery GPS snapshot"
            />
          </div>

          {/* Local Intruder Selfie */}
          <div className="pt-4">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                  <p className="text-sm font-medium text-[#111318] dark:text-white">
                    Intruder Selfie (Local Only)
                  </p>
                </div>
                <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Takes a front-camera photo saved only on your device after an anti-theft trigger, Duress PIN, or 3 wrong PIN tries.
                </p>
              </div>
              <ToggleSwitch
                checked={settings.intruderSelfieEnabled}
                onChange={(val) => onUpdateSettings({ intruderSelfieEnabled: val })}
                label="Toggle local intruder selfie"
              />
            </div>
            {settings.intruderSelfieEnabled && onTestSelfie && (
              <button
                type="button"
                onClick={onTestSelfie}
                className="mt-2.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] bg-[#F8F9FB] px-3 text-xs font-medium text-[#111318] transition-colors hover:bg-[#ECEFF3] dark:border-[#2C313B] dark:bg-[#1E222C] dark:text-white dark:hover:bg-[#262B37]"
              >
                <Camera className="h-3.5 w-3.5 text-[#E54823]" aria-hidden="true" />
                <span>Test local selfie</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Decoy Screens, Trusted Contacts Circle & Intruder Log */}
        <div className="space-y-5">
          {/* Fake Shutdown & Fake Airplane Mode Decoys */}
          <div className="rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
            <div className="flex items-center gap-2">
              <Power className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#111318] dark:text-white">
                Decoy Screens — Track It Even If It&apos;s Off
              </p>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
              Keep PingBack armed silently behind a convincing shutdown or airplane-mode screen. Triple-tap the top-left corner to exit
              {hasPinLock ? (hasDuressPin ? ' (PIN or silent Duress PIN).' : ' (PIN required).') : '.'}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={onEnterFakePowerOff}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#111318] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#232833] dark:bg-white dark:text-[#111318] dark:hover:bg-[#E5E7EB]"
              >
                <Power className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Fake Power-Off</span>
              </button>
              <button
                type="button"
                onClick={onEnterFakeAirplane}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D8DCE3] bg-white px-3 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#ECEFF3] dark:border-[#2C313B] dark:bg-[#161920] dark:text-white dark:hover:bg-[#222732]"
              >
                <Plane className="h-3.5 w-3.5 text-[#E54823]" aria-hidden="true" />
                <span>Fake Airplane Mode</span>
              </button>
            </div>
          </div>

          {/* Trusted Emergency Contacts Circle */}
          <div className="rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#111318] dark:text-white">
                Trusted Contacts ({contacts.length}/5)
              </p>
              {contacts.length < 5 && !addingContact && (
                <button
                  type="button"
                  onClick={() => setAddingContact(true)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D8DCE3] bg-white px-2.5 text-xs font-medium text-[#111318] hover:bg-[#ECEFF3] dark:border-[#2C313B] dark:bg-[#161920] dark:text-white"
                >
                  <UserPlus className="h-3.5 w-3.5 text-[#E54823]" aria-hidden="true" />
                  <span>Add</span>
                </button>
              )}
            </div>

            {contacts.length > 0 ? (
              <div className="mt-2.5 divide-y divide-[#E4E7EC] dark:divide-[#242934]">
                {contacts.map((c) => {
                  const clean = c.phone.replace(/[^+\d]/g, '');
                  return (
                    <div key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#111318] dark:text-white">
                          {c.name}
                          {c.relation ? (
                            <span className="ml-1.5 text-xs font-normal text-[#6B7280] dark:text-[#9CA3AF]">
                              · {c.relation}
                            </span>
                          ) : null}
                        </p>
                        <p className="truncate font-mono text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                          {c.phone}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {clean && (
                          <>
                            <a
                              href={`tel:${clean}`}
                              aria-label={`Call ${c.name}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D8DCE3] bg-white text-[#111318] hover:bg-[#ECEFF3] dark:border-[#2C313B] dark:bg-[#161920] dark:text-white"
                            >
                              <PhoneCall className="h-3.5 w-3.5 text-[#E54823]" aria-hidden="true" />
                            </a>
                            <a
                              href={`sms:${clean}?body=${encodedShareText}`}
                              aria-label={`Send SOS SMS to ${c.name}`}
                              className="inline-flex h-9 items-center justify-center rounded-lg border border-[#D8DCE3] bg-white px-2.5 text-[11px] font-semibold text-[#111318] hover:bg-[#ECEFF3] dark:border-[#2C313B] dark:bg-[#161920] dark:text-white"
                            >
                              SMS
                            </a>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveContact(c.id)}
                          aria-label={`Remove ${c.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#6B7280] hover:text-[#C63614] dark:text-[#9CA3AF]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              !addingContact && (
                <p className="mt-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                  Add family or trusted friends for one-tap SOS calls and SMS alerts containing your last local GPS and IMEI.
                </p>
              )
            )}

            {addingContact && (
              <form onSubmit={handleAddContact} className="mt-3 space-y-2 rounded-xl border border-[#E4E7EC] bg-white p-3 dark:border-[#262B36] dark:bg-[#161920]">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    maxLength={48}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Name (e.g. Mom)"
                    className="min-h-[40px] rounded-lg border border-[#D8DCE3] bg-[#F8F9FB] px-3 text-xs text-[#111318] placeholder:text-[#8A92A0] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
                  />
                  <input
                    type="text"
                    maxLength={24}
                    value={newRelation}
                    onChange={(e) => setNewRelation(e.target.value)}
                    placeholder="Relation (optional)"
                    className="min-h-[40px] rounded-lg border border-[#D8DCE3] bg-[#F8F9FB] px-3 text-xs text-[#111318] placeholder:text-[#8A92A0] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
                  />
                </div>
                <input
                  type="tel"
                  required
                  maxLength={24}
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Phone number"
                  className="min-h-[40px] w-full rounded-lg border border-[#D8DCE3] bg-[#F8F9FB] px-3 text-xs text-[#111318] placeholder:text-[#8A92A0] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#E54823] px-3 text-xs font-semibold text-white hover:bg-[#CC3D1C]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save contact</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingContact(false)}
                    className="min-h-[38px] rounded-lg border border-[#D8DCE3] px-3 text-xs font-medium text-[#111318] dark:border-[#2C313B] dark:text-white"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="mt-3 space-y-2.5 border-t border-[#E4E7EC] pt-3 dark:border-[#242934]">
              <textarea
                rows={2}
                maxLength={180}
                value={settings.sosMessage}
                onChange={(e) => onUpdateSettings({ sosMessage: e.target.value })}
                placeholder="SOS message..."
                className="w-full rounded-xl border border-[#D8DCE3] bg-white px-3.5 py-2 text-xs text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#161920] dark:text-white"
              />
              <div className="flex flex-wrap gap-2">
                {primaryPhone && (
                  <a
                    href={`tel:${primaryPhone}`}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D8DCE3] bg-white px-3 text-xs font-semibold text-[#111318] hover:bg-[#ECEFF3] whitespace-nowrap dark:border-[#2C313B] dark:bg-[#161920] dark:text-white"
                  >
                    <PhoneCall className="h-3.5 w-3.5 text-[#E54823]" aria-hidden="true" />
                    <span>Quick Call</span>
                  </a>
                )}
                <a
                  href={`sms:${primaryPhone}?body=${encodedShareText}`}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D8DCE3] bg-white px-3 text-xs font-semibold text-[#111318] hover:bg-[#ECEFF3] whitespace-nowrap dark:border-[#2C313B] dark:bg-[#161920] dark:text-white"
                >
                  <span>SOS SMS</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => void handleShareSosAll()}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#111318] px-3 text-xs font-semibold text-white hover:bg-[#232833] whitespace-nowrap dark:bg-white dark:text-[#111318]"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Share Live Info</span>
                </button>
              </div>
              {shareNote && (
                <p className="text-xs font-medium text-[#E54823]">{shareNote}</p>
              )}
            </div>
          </div>

          {/* Intruder Selfie Gallery */}
          {intruderSnapshots.length > 0 && (
            <div className="rounded-2xl bg-[#F5F6F8] p-4 dark:bg-[#0D0F13]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#111318] dark:text-white">
                  Saved Intruder Photos ({intruderSnapshots.length})
                </p>
                <button
                  type="button"
                  onClick={onClearSnapshots}
                  className="text-xs font-medium text-[#6B7280] hover:text-[#E54823] dark:text-[#9CA3AF]"
                >
                  Clear all
                </button>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {intruderSnapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="group relative overflow-hidden rounded-xl border border-[#E4E7EC] bg-black dark:border-[#262B36]"
                  >
                    <img
                      src={snap.dataUrl}
                      alt={snap.reason}
                      className="h-24 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => onDeleteSnapshot(snap.id)}
                      aria-label="Delete intruder photo"
                      className="absolute top-1 right-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-[#E54823]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <p className="truncate bg-black/75 px-1.5 py-1 text-[10px] text-white/90">
                      {new Date(snap.timestamp).toLocaleTimeString(undefined, {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
