import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, WifiOff, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const PwaControls: React.FC = () => {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissedInstall, setDismissedInstall] = useState(false);
  const [updateWaiting, setUpdateWaiting] = useState<ServiceWorker | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          if (reg.waiting) setUpdateWaiting(reg.waiting);
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setUpdateWaiting(installing);
              }
            });
          });
        })
        .catch(() => undefined);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleApplyUpdate = () => {
    if (updateWaiting) {
      updateWaiting.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  };

  return (
    <>
      {isOffline && (
        <div
          role="status"
          className="fixed top-0 inset-x-0 z-50 bg-[#703719] text-white px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>You are offline. Online AI, login, and sync features require an internet connection.</span>
        </div>
      )}

      {updateWaiting && (
        <div className="fixed bottom-20 sm:bottom-5 right-4 z-50 bg-[#004526] text-white px-4 py-3 rounded-2xl border border-[#1B5E3A] shadow-lg flex items-center gap-3 text-xs sm:text-sm">
          <span>A new version of AarogyaSeva is ready.</span>
          <button
            type="button"
            onClick={handleApplyUpdate}
            className="px-3 py-1.5 rounded-xl bg-white text-[#004526] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Update
          </button>
        </div>
      )}

      {installPrompt && !dismissedInstall && !updateWaiting && (
        <div className="fixed bottom-20 sm:bottom-5 left-4 z-50 bg-white border border-[#C0C9BF] px-4 py-3 rounded-2xl shadow-md flex items-center gap-3 text-xs sm:text-sm text-[#18201B]">
          <span className="font-semibold text-[#004526]">Install AarogyaSeva App</span>
          <button
            type="button"
            onClick={handleInstall}
            className="px-3 py-1.5 rounded-xl bg-[#004526] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Install
          </button>
          <button
            type="button"
            onClick={() => setDismissedInstall(true)}
            aria-label="Dismiss install prompt"
            className="p-1 text-[#47524B] hover:text-[#18201B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
};
