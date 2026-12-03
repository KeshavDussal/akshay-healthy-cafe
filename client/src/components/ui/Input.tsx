import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftAddon?: ReactNode;
  rightAddon?: ReactNode;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      id,
      label,
      hint,
      error,
      leftAddon,
      rightAddon,
      required,
      disabled,
      className,
      containerClassName,
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;
    const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

    return (
      <div className={cn("w-full", containerClassName)}>
        {label && (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink"
          >
            {label}
            {required && (
              <span className="ml-1 text-red-600" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}

        <div className="relative flex items-center">
          {leftAddon && (
            <span className="pointer-events-none absolute left-3.5 text-ink-muted">
              {leftAddon}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            required={required}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            className={cn(
              "w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:outline-none focus:ring-2",
              leftAddon ? "pl-10" : undefined,
              rightAddon ? "pr-10" : undefined,
              error
                ? "border-red-500 focus:border-red-600 focus:ring-red-200"
                : "border-forest/20 focus:border-forest focus:ring-forest/15",
              disabled && "cursor-not-allowed bg-oat-warm/60 opacity-70",
              className
            )}
            {...rest}
          />

          {rightAddon && <span className="absolute right-3.5 text-ink-muted">{rightAddon}</span>}
        </div>

        {error ? (
          <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-red-600">
            {error}
          </p>
        ) : (
          hint && (
            <p id={hintId} className="mt-1.5 text-xs text-ink-muted">
              {hint}
            </p>
          )
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
