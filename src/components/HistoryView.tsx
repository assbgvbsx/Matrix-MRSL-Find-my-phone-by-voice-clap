import React, { useState } from 'react';
import { BellRing, Hand, Mic, ShieldAlert, Trash2 } from 'lucide-react';
import { HistoryEntry, TriggerSource } from '../types';

interface HistoryViewProps {
  history: HistoryEntry[];
  onClearHistory: () => void;
}

type FilterOption = 'all' | 'security' | TriggerSource;

export const HistoryView: React.FC<HistoryViewProps> = ({ history, onClearHistory }) => {
  const [filter, setFilter] = useState<FilterOption>('all');

  const securitySources: TriggerSource[] = ['motion', 'collision', 'charger', 'sos', 'intruder', 'duress'];
  const filtered =
    filter === 'all'
      ? history
      : filter === 'security'
        ? history.filter((h) => securitySources.includes(h.source))
        : history.filter((h) => h.source === filter);

  const formatTimestamp = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8 lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#111318] dark:text-white">
              Trigger History
            </h2>
            <p className="mt-0.5 text-sm text-[#5A6270] dark:text-[#9CA3AF]">
              Recent times your phone responded to a clap, voice phrase, or test.
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D8DCE3] px-3 text-xs font-medium text-[#5A6270] transition-colors hover:border-[#E54823] hover:text-[#E54823] whitespace-nowrap dark:border-[#2C313B] dark:text-[#9CA3AF]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear log</span>
            </button>
          )}
        </div>

        {/* Filter segmented tabs */}
        <div className="mt-5 inline-flex flex-wrap gap-1 rounded-xl bg-[#F2F4F7] p-1 dark:bg-[#0D0F13]">
          {([
            { id: 'all', label: 'All' },
            { id: 'clap', label: 'Clap' },
            { id: 'voice', label: 'Voice' },
            { id: 'security', label: 'Security' },
            { id: 'test', label: 'Tests' },
          ] as { id: FilterOption; label: string }[]).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`min-h-[36px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === opt.id
                  ? 'bg-white text-[#111318] shadow-sm dark:bg-[#232833] dark:text-white'
                  : 'text-[#5A6270] hover:text-[#111318] dark:text-[#9CA3AF]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="mt-8 rounded-2xl bg-[#F5F6F8] px-6 py-12 text-center dark:bg-[#0D0F13]">
            <BellRing className="mx-auto h-7 w-7 text-[#9CA3AF]" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-[#111318] dark:text-white">
              No triggers recorded yet
            </p>
            <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              Start listening or run a test alert to log events here.
            </p>
          </div>
        ) : (
          <div className="mt-5 divide-y divide-[#ECEEF2] dark:divide-[#242934]">
            {filtered.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F2F4F7] text-[#4B5362] dark:bg-[#232833] dark:text-[#D1D5DB]">
                    {entry.source === 'clap' ? (
                      <Hand className="h-4 w-4" aria-hidden="true" />
                    ) : entry.source === 'voice' ? (
                      <Mic className="h-4 w-4" aria-hidden="true" />
                    ) : securitySources.includes(entry.source) ? (
                      <ShieldAlert className="h-4 w-4 text-[#E54823]" aria-hidden="true" />
                    ) : (
                      <BellRing className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#111318] dark:text-white">
                      {entry.detail}
                    </p>
                    <p className="font-mono text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                      {formatTimestamp(entry.timestamp)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-[#5A6270] dark:text-[#9CA3AF]">
                  <span>{entry.durationSec}s</span>
                  {typeof entry.peakLevel === 'number' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{entry.peakLevel}% peak</span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Practical readiness guide */}
      <aside className="rounded-3xl border border-[#E4E7EC] bg-white p-6 dark:border-[#262B36] dark:bg-[#161920] sm:p-8 lg:col-span-4">
        <h3 className="font-display text-lg font-semibold text-[#111318] dark:text-white">
          Best setup tips
        </h3>
        <div className="mt-4 divide-y divide-[#ECEEF2] text-sm text-[#4B5362] dark:divide-[#242934] dark:text-[#CBD5E1]">
          <div className="py-3.5 first:pt-0">
            <p className="font-medium text-[#111318] dark:text-white">Screen-off listening</p>
            <p className="mt-1 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
              Inside the PingBack Android APK, turn on Screen-Off Guard and Unrestricted Battery so offline clap, motion, and charger alarms keep running when your screen is locked.
            </p>
          </div>
          <div className="py-3.5">
            <p className="font-medium text-[#111318] dark:text-white">Real phone ringtone &amp; vibration</p>
            <p className="mt-1 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
              The APK plays your phone&apos;s default ringtone and max-strength alarm vibration (even on Silent). In regular browsers, upload your own tone in the Alert tab.
            </p>
          </div>
          <div className="py-3.5">
            <p className="font-medium text-[#111318] dark:text-white">Rear LED flash support</p>
            <p className="mt-1 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
              The rear camera LED torch works directly in the Android APK (including SOS Morse code) and in Android Chrome. Other browsers fall back to bright screen strobe.
            </p>
          </div>
          <div className="py-3.5 last:pb-0">
            <p className="font-medium text-[#111318] dark:text-white">Anti-theft &amp; privacy</p>
            <p className="mt-1 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
              Set a local PIN in the Security tab to block thieves from silencing alarms, lock your decoy screen, and keep intruder selfies saved strictly on this device.
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
};
