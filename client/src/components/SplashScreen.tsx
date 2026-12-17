import { Leaf } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";

const MIN_SPLASH_MS = 900;
const MAX_SPLASH_MS = 1600;
const FADE_OUT_MS = 320;

export default function SplashScreen() {
  const { loading: settingsLoading, settings } = useWebsiteSettings();
  const { loading: authLoading } = useAuth();

  const [minElapsed, setMinElapsed] = useState(false);
  const [forceReady, setForceReady] = useState(false);
  const [fading, setFading] = useState(false);
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    const minTimer = window.setTimeout(() => setMinElapsed(true), MIN_SPLASH_MS);
    const maxTimer = window.setTimeout(() => setForceReady(true), MAX_SPLASH_MS);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  const dataReady = !settingsLoading && !authLoading;
  const shouldDismiss = (minElapsed && dataReady) || forceReady;

  useEffect(() => {
    if (!shouldDismiss || fading) return;
    setFading(true);
    const unmountTimer = window.setTimeout(() => setMounted(false), FADE_OUT_MS);
    return () => window.clearTimeout(unmountTimer);
  }, [shouldDismiss, fading]);

  if (!mounted) {
    return null;
  }

  const dismissNow = () => {
    if (fading) return;
    setFading(true);
    window.setTimeout(() => setMounted(false), FADE_OUT_MS);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Loading ${settings.cafeName}`}
      onClick={dismissNow}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-forest px-6 text-oat transition-opacity duration-300 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Subtle botanical theme glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(200,109,59,0.22),transparent_50%),radial-gradient(circle_at_bottom_left,rgba(250,247,242,0.1),transparent_48%)]"
      />

      <div className="relative flex flex-col items-center text-center">
        {/* Brand Logo inside animated theme ring */}
        <div className="relative flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32">
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-spin rounded-full border-[3px] border-oat/20 border-t-terracotta border-r-oat"
          />
          <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-3xl border border-oat/30 bg-oat p-2 shadow-2xl sm:h-24 sm:w-24">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.cafeName}
                className="h-full w-full rounded-2xl object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-2xl bg-forest text-oat">
                <Leaf className="h-10 w-10 text-oat" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>

        <h2 className="mt-6 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          {settings.cafeName}
        </h2>
        <p className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-terracotta">
          {settings.brandSubtitle}
        </p>
        <p className="mt-2 max-w-xs text-xs text-oat/75">
          Zero maida · Zero refined sugar · Fresh &amp; hygienic
        </p>

        {/* Sleek Theme Progress Track */}
        <div className="mt-6 h-1.5 w-44 overflow-hidden rounded-full bg-white/15">
          <div className="animate-akshav-bar h-full w-1/2 rounded-full bg-gradient-to-r from-terracotta via-oat to-terracotta" />
        </div>
      </div>
    </div>
  );
}
