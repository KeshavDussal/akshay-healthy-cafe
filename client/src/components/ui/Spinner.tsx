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
  forest: "border-forest/20 border-t-forest",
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
        "flex flex-col items-center justify-center rounded-2xl border border-forest/10 bg-white/80 px-6 py-12 text-center",
        className
      )}
    >
      <Spinner size={size} tone="forest" label={message} />
      <p className="mt-3 text-sm font-medium text-ink-muted">{message}</p>
    </div>
  );
}
