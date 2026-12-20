import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC<{ variant?: 'subtle' | 'solid' }> = ({ variant = 'subtle' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'solid'
            ? 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#111318] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#272B35] whitespace-nowrap shrink-0 dark:bg-white dark:text-[#111318] dark:hover:bg-[#E5E7EB]'
            : 'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#D8DCE3] bg-white px-3.5 py-2 text-sm font-medium text-[#111318] transition-colors hover:bg-[#F5F6F8] whitespace-nowrap shrink-0 dark:border-[#2C313B] dark:bg-[#1C2029] dark:text-[#F3F4F6] dark:hover:bg-[#252A36]'
        }
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#D8DCE3] bg-white px-3.5 py-2 text-sm font-medium text-[#111318] transition-colors hover:bg-[#F5F6F8] whitespace-nowrap shrink-0 dark:border-[#2C313B] dark:bg-[#1C2029] dark:text-[#F3F4F6] dark:hover:bg-[#252A36]"
        >
          <Share className="h-4 w-4" aria-hidden="true" />
          <span>Add to Home</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center">
            <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-[#161920]">
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-display text-lg font-semibold text-[#111318] dark:text-white">
                  Install on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-[#5A6270] hover:bg-[#F5F6F8] dark:text-[#9CA3AF] dark:hover:bg-[#242934]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#4B5362] dark:text-[#CBD5E1]">
                <li>1. Tap the <strong>Share</strong> button in your Safari toolbar.</li>
                <li>2. Scroll down and select <strong>Add to Home Screen</strong>.</li>
                <li>3. Open <strong>PingBack</strong> from your home screen for quick full-screen access.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 min-h-[44px] w-full rounded-xl bg-[#111318] py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#272B35] dark:bg-white dark:text-[#111318]"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="mb-4 flex items-center gap-2.5 rounded-xl border border-[#F3D19E] bg-[#FFF8EE] px-4 py-2.5 text-sm text-[#8A4B08] dark:border-[#6B4A1D] dark:bg-[#2B2012] dark:text-[#FCD392]"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Offline mode active — clap detection and ringtones still work locally.</span>
    </div>
  );
};
