import { Download, RefreshCw, Share, WifiOff, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  applySwUpdate,
  isIosSafariBrowser,
  isRunningStandalonePwa,
  subscribeToSwUpdate,
  type BeforeInstallPromptEvent,
} from "../lib/pwa";

const DISMISS_STORAGE_KEY = "akshav_pwa_install_dismissed_at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function wasRecentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp)) return false;
    return Date.now() - timestamp < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

function recordDismissal(): void {
  try {
    localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

export default function PwaPrompt() {
  const { pathname } = useLocation();
  const isInstallSuppressedRoute =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/menu") ||
    pathname.startsWith("/cart") ||
    pathname.startsWith("/checkout");

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(() => wasRecentlyDismissed());
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== "undefined" && !navigator.onLine
  );
  const [waitingRegistration, setWaitingRegistration] = useState<ServiceWorkerRegistration | null>(
    null
  );

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const unsubscribeSw = subscribeToSwUpdate((reg) => {
      setWaitingRegistration(reg);
    });

    if (isRunningStandalonePwa()) {
      return () => {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
        unsubscribeSw();
      };
    }

    if (isIosSafariBrowser() && !wasRecentlyDismissed()) {
      setShowIosTip(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosTip(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      unsubscribeSw();
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "dismissed") {
      recordDismissal();
      setDismissed(true);
    }
    setDeferredPrompt(null);
  };

  const handleDismissInstall = () => {
    recordDismissal();
    setDismissed(true);
    setShowIosTip(false);
  };

  const showInstallBanner =
    !isInstallSuppressedRoute &&
    !dismissed &&
    !isRunningStandalonePwa() &&
    (Boolean(deferredPrompt) || showIosTip);

  return (
    <>
      {isOffline && (
        <div
          role="status"
          className="fixed inset-x-0 top-0 z-[95] flex items-center justify-center gap-2 bg-amber-900 px-4 py-1.5 text-xs font-semibold text-oat shadow"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>You&apos;re offline — reconnect to place orders or load live prices.</span>
        </div>
      )}

      {waitingRegistration && (
        <div
          role="status"
          className="fixed bottom-20 left-3 right-3 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-forest/20 bg-forest px-4 py-3 text-oat shadow-2xl md:bottom-5 md:left-auto md:right-5"
        >
          <div className="flex items-center gap-2.5 text-xs font-medium">
            <RefreshCw className="h-4 w-4 shrink-0 text-terracotta" aria-hidden="true" />
            <span>A newer version of Akshav Cafe is ready.</span>
          </div>
          <button
            type="button"
            onClick={() => applySwUpdate(waitingRegistration)}
            className="shrink-0 rounded-xl bg-terracotta px-3 py-1.5 text-xs font-bold text-white transition hover:bg-terracotta-dark"
          >
            Refresh
          </button>
        </div>
      )}

      {showInstallBanner && !waitingRegistration && (
        <aside
          aria-label="Install Akshav Healthy Cafe App"
          className="fixed bottom-20 left-3 right-3 z-40 mx-auto max-w-md rounded-2xl border border-forest/15 bg-white/95 p-3.5 shadow-xl backdrop-blur-md md:bottom-5 md:left-auto md:right-5"
        >
          <div className="flex items-center gap-3">
            <img
              src="/icons/pwa-192x192.png"
              alt="Akshav Cafe App Icon"
              className="h-11 w-11 shrink-0 rounded-xl shadow-sm"
            />

            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-ink">Install Akshav Cafe App</p>
              {deferredPrompt ? (
                <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                  Faster ordering, live tracking &amp; quick home-screen access.
                </p>
              ) : (
                <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] leading-snug text-ink-muted">
                  <span>Tap</span>
                  <Share className="inline h-3 w-3 text-forest" aria-hidden="true" />
                  <strong>Share</strong>
                  <span>then</span>
                  <strong>&ldquo;Add to Home Screen&rdquo;</strong>.
                </p>
              )}
            </div>

            {deferredPrompt && (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-forest px-3 py-2 text-xs font-bold text-oat transition hover:bg-forest-dark"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Install
              </button>
            )}

            <button
              type="button"
              onClick={handleDismissInstall}
              aria-label="Dismiss install prompt"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-oat hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
