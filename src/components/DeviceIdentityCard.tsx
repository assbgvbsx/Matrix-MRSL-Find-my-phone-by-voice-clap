import React, { useState } from 'react';
import { Check, Copy, FileText, Hash, Smartphone } from 'lucide-react';
import { buildTheftReport, formatImei, validateImei } from '../lib/imeiUtils';
import { DeviceIdentity, GpsSnapshot, RecoveryCard } from '../types';

interface DeviceIdentityCardProps {
  identity: DeviceIdentity;
  gpsSnapshot: GpsSnapshot | null;
  recoveryCard: RecoveryCard;
  onUpdateIdentity: (identity: DeviceIdentity) => void;
}

export const DeviceIdentityCard: React.FC<DeviceIdentityCardProps> = ({
  identity,
  gpsSnapshot,
  recoveryCard,
  onUpdateIdentity,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const imei1Check = validateImei(identity.imei1);
  const imei2Check = validateImei(identity.imei2);

  const copyText = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const updateField = (patch: Partial<DeviceIdentity>) => {
    onUpdateIdentity({
      ...identity,
      ...patch,
      updatedAt: Date.now(),
    });
  };

  const canCopyReport = Boolean(
    identity.deviceModel.trim() || identity.imei1 || identity.imei2 || identity.serialNumber.trim()
  );

  return (
    <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            <Hash className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
            <span>IMEI &amp; Device Identity Vault</span>
          </div>
          <h2 className="font-display mt-1.5 text-xl font-semibold text-[#111318] dark:text-white">
            IMEI Tracker &amp; Theft Report
          </h2>
        </div>

        <button
          type="button"
          disabled={!canCopyReport}
          onClick={() =>
            void copyText('report', buildTheftReport(identity, gpsSnapshot, recoveryCard))
          }
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#111318] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#232833] disabled:opacity-40 whitespace-nowrap dark:bg-white dark:text-[#111318] dark:hover:bg-[#E5E7EB]"
        >
          {copiedKey === 'report' ? (
            <Check className="h-3.5 w-3.5 text-[#E54823]" aria-hidden="true" />
          ) : (
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copiedKey === 'report' ? 'Report copied' : 'Copy theft report'}</span>
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-[#5A6270] dark:text-[#9CA3AF]">
        Save your phone&apos;s IMEI locally so it&apos;s ready for carrier blocking or police reports if lost. Dial <span className="font-mono font-semibold text-[#111318] dark:text-white">*#06#</span> on your phone to view IMEI numbers. Stored strictly on this device—web apps cannot trace phones via IMEI over the internet.
      </p>

      <div className="mt-4 space-y-3.5">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="id-model"
              className="block text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]"
            >
              Phone model
            </label>
            <input
              id="id-model"
              type="text"
              maxLength={80}
              value={identity.deviceModel}
              onChange={(e) => updateField({ deviceModel: e.target.value })}
              placeholder="e.g. Realme GT Neo"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 text-sm text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="id-carrier"
              className="block text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]"
            >
              Carrier / SIM note
            </label>
            <input
              id="id-carrier"
              type="text"
              maxLength={80}
              value={identity.carrierNote}
              onChange={(e) => updateField({ carrierNote: e.target.value })}
              placeholder="e.g. Jio / Airtel / Verizon"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 text-sm text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
            />
          </div>
        </div>

        {/* IMEI 1 with live Luhn checksum validation */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="id-imei1"
              className="text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]"
            >
              IMEI 1 (Primary SIM)
            </label>
            {identity.imei1 && (
              <button
                type="button"
                onClick={() => void copyText('imei1', identity.imei1)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5A6270] hover:text-[#E54823] dark:text-[#9CA3AF]"
              >
                {copiedKey === 'imei1' ? (
                  <Check className="h-3 w-3 text-[#E54823]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3 w-3" aria-hidden="true" />
                )}
                <span>{copiedKey === 'imei1' ? 'Copied' : 'Copy'}</span>
              </button>
            )}
          </div>
          <input
            id="id-imei1"
            type="text"
            inputMode="numeric"
            maxLength={19}
            value={formatImei(identity.imei1)}
            onChange={(e) => updateField({ imei1: e.target.value.replace(/\D/g, '').slice(0, 15) })}
            placeholder="00 000000 000000 0"
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 font-mono text-sm tabular-nums text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
          />
          <p
            className={`mt-1 text-xs ${
              imei1Check.state === 'valid'
                ? 'text-[#15803D] dark:text-[#4ADE80]'
                : imei1Check.state === 'invalid'
                  ? 'text-[#C63614] dark:text-[#FCA997]'
                  : 'text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            {imei1Check.message}
          </p>
        </div>

        {/* IMEI 2 & Serial */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="id-imei2"
                className="text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]"
              >
                IMEI 2 (Dual SIM, optional)
              </label>
              {identity.imei2 && (
                <button
                  type="button"
                  onClick={() => void copyText('imei2', identity.imei2)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#5A6270] hover:text-[#E54823] dark:text-[#9CA3AF]"
                >
                  {copiedKey === 'imei2' ? (
                    <Check className="h-3 w-3 text-[#E54823]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{copiedKey === 'imei2' ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>
            <input
              id="id-imei2"
              type="text"
              inputMode="numeric"
              maxLength={19}
              value={formatImei(identity.imei2)}
              onChange={(e) =>
                updateField({ imei2: e.target.value.replace(/\D/g, '').slice(0, 15) })
              }
              placeholder="Optional second slot"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 font-mono text-sm tabular-nums text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
            />
            {identity.imei2 && (
              <p
                className={`mt-1 text-xs ${
                  imei2Check.state === 'valid'
                    ? 'text-[#15803D] dark:text-[#4ADE80]'
                    : imei2Check.state === 'invalid'
                      ? 'text-[#C63614] dark:text-[#FCA997]'
                      : 'text-[#6B7280] dark:text-[#9CA3AF]'
                }`}
              >
                {imei2Check.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="id-serial"
              className="block text-xs font-medium text-[#5A6270] dark:text-[#9CA3AF]"
            >
              Serial number (optional)
            </label>
            <input
              id="id-serial"
              type="text"
              maxLength={40}
              value={identity.serialNumber}
              onChange={(e) => updateField({ serialNumber: e.target.value })}
              placeholder="Found in Settings → About"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#D8DCE3] bg-[#F8F9FB] px-3.5 font-mono text-sm text-[#111318] placeholder:text-[#8A92A0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E54823] dark:border-[#2C313B] dark:bg-[#0D0F13] dark:text-white"
            />
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-2xl bg-[#F5F6F8] px-4 py-3 text-xs text-[#5A6270] dark:bg-[#0D0F13] dark:text-[#9CA3AF]">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#E54823]" aria-hidden="true" />
          <p className="leading-relaxed">
            Auto-saved locally only. If stolen, use your copied report with your mobile carrier and official government/police IMEI blocking portal (e.g. CEIR in India or carrier blacklist).
          </p>
        </div>
      </div>
    </section>
  );
};
