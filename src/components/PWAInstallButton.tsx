import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-gradient-to-b from-emerald-400 to-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-[0_6px_18px_rgba(16,185,129,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all hover:from-emerald-300 hover:to-emerald-400 active:translate-y-[1px]"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-white/15 bg-gradient-to-b from-slate-800 to-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 shadow-[0_5px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.1)] transition-all hover:from-slate-700 hover:to-slate-800 active:translate-y-[1px]"
        >
          <Smartphone className="h-3.5 w-3.5" />
          <span>Install on iOS</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0d1424] p-6 shadow-2xl">
              <h3 className="text-base font-semibold text-white">
                Install KUBATONE Offline App
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
                <br />
                3. Launch anytime from your Home Screen — works 100% offline.
              </p>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 shadow-[0_6px_18px_rgba(16,185,129,0.4)] hover:bg-emerald-400 active:translate-y-[1px]"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
