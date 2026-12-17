import { Leaf } from "lucide-react";
import { cn } from "../../lib/cn";

export type SpinnerSize = "sm" | "md" | "lg";
export type SpinnerTone = "forest" | "terracotta" | "light";

export interface SpinnerProps {
  size?: SpinnerSize;
  tone?: SpinnerTone;
  label?: string;
  className?: string;
}

const SIZE_MAP: Record<SpinnerSize, string> = {
  sm: "h-4 w-4 border-2",
  md: "h-6 w-6 border-2",
  lg: "h-9 w-9 border-[3px]",
};

const TONE_MAP: Record<SpinnerTone, string> = {
  forest: "border-forest/20 border-t-forest border-r-terracotta/70",
  terracotta: "border-terracotta/25 border-t-terracotta",
  light: "border-white/30 border-t-white",
};

export function Spinner({
  size = "md",
  tone = "forest",
  label = "Loading",
  className,
}: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cn(
        "inline-block animate-spin rounded-full",
        SIZE_MAP[size],
        TONE_MAP[tone],
        className
      )}
    />
  );
}

export interface BrandLoaderProps {
  label?: string;
  compact?: boolean;
  className?: string;
}

export function BrandLoader({
  label = "Preparing fresh data...",
  compact = false,
  className,
}: BrandLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center justify-center gap-3",
        compact ? "flex-row" : "flex-col",
        className
      )}
    >
      <div
        className={cn(
          "relative flex items-center justify-center",
          compact ? "h-8 w-8" : "h-14 w-14"
        )}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-spin rounded-full border-[2.5px] border-forest/15 border-t-forest border-r-terracotta"
        />
        <span
          aria-hidden="true"
          className={cn(
            "flex items-center justify-center rounded-full bg-oat text-forest shadow-sm",
            compact ? "h-5 w-5" : "h-9 w-9"
          )}
        >
          <Leaf className={compact ? "h-3 w-3 text-terracotta" : "h-4 w-4 text-forest"} />
        </span>
      </div>
      {label && (
        <span
          className={cn("font-medium text-ink-muted", compact ? "text-xs sm:text-sm" : "text-sm")}
        >
          {label}
        </span>
      )}
    </div>
  );
}

export interface LoadingStateProps {
  message?: string;
  size?: SpinnerSize;
  className?: string;
}

export function LoadingState({
  message = "Preparing fresh data...",
  size = "lg",
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-forest/15 bg-white/90 px-6 py-12 text-center shadow-sm",
        className
      )}
    >
      <BrandLoader label={message} compact={size === "sm"} />
    </div>
  );
}
