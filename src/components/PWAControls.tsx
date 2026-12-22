import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { Lang } from '../types/silva';

export const PWAInstallButton: React.FC<{ lang: Lang; compact?: boolean }> = ({ lang, compact }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0D2B6B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#091F4F] transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{compact ? (lang === 'bn' ? 'ইন্সটল' : 'Install') : lang === 'bn' ? 'অ্যাপ ইন্সটল করুন' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#DCE3F0] bg-white px-3 py-2 text-xs font-medium text-[#0F1C36] hover:bg-[#F4F6FA] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>{lang === 'bn' ? 'ইন্সটল (iOS)' : 'Install iOS'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#0F1C36]">
                  {lang === 'bn' ? 'iPhone / iPad-এ ইন্সটল করুন' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4E5E7A] hover:bg-[#F4F6FA]"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#4E5E7A]">
                {lang === 'bn'
                  ? '১. Safari টুলবারের Share বাটনে ট্যাপ করুন। ২. নিচে স্ক্রোল করে Add to Home Screen বেছে নিন।'
                  : '1. Tap the Share button in the Safari toolbar. 2. Scroll down and select Add to Home Screen.'}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-xl bg-[#0D2B6B] text-sm font-semibold text-white hover:bg-[#091F4F]"
              >
                {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineBanner: React.FC<{ lang: Lang }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 right-4 md:left-auto md:right-6 z-50 flex items-center gap-2.5 rounded-xl bg-[#7C4A03] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>
        {lang === 'bn'
          ? 'অফলাইন মোড — ইন্টারনেট ফিরলে ক্লাউড সিঙ্ক হবে।'
          : 'Offline mode — Changes require a connection to sync.'}
      </span>
    </div>
  );
};
