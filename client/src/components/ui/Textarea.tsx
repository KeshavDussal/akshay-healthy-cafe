import { forwardRef, useId, type TextareaHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  showCount?: boolean;
  containerClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      id,
      label,
      hint,
      error,
      showCount = false,
      maxLength,
      value,
      defaultValue,
      required,
      disabled,
      rows = 4,
      className,
      containerClassName,
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const textareaId = id ?? generatedId;
    const hintId = hint ? `${textareaId}-hint` : undefined;
    const errorId = error ? `${textareaId}-error` : undefined;
    const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

    const currentLength =
      typeof value === "string"
        ? value.length
        : typeof defaultValue === "string"
          ? defaultValue.length
          : 0;

    return (
      <div className={cn("w-full", containerClassName)}>
        {label && (
          <label
            htmlFor={textareaId}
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

        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          maxLength={maxLength}
          value={value}
          defaultValue={defaultValue}
          required={required}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={cn(
            "w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:outline-none focus:ring-2",
            error
              ? "border-red-500 focus:border-red-600 focus:ring-red-200"
              : "border-forest/20 focus:border-forest focus:ring-forest/15",
            disabled && "cursor-not-allowed bg-oat-warm/60 opacity-70",
            className
          )}
          {...rest}
        />

        <div className="mt-1.5 flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {error ? (
              <p id={errorId} role="alert" className="text-xs font-medium text-red-600">
                {error}
              </p>
            ) : (
              hint && (
                <p id={hintId} className="text-xs text-ink-muted">
                  {hint}
                </p>
              )
            )}
          </div>

          {showCount && (
            <span className="shrink-0 text-[11px] text-ink-muted">
              {currentLength}
              {maxLength ? ` / ${maxLength}` : ""}
            </span>
          )}
        </div>
      </div>
    );
  }
);

Textarea.displayName = "Textarea";
