import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { ToastContext, type ToastPayload, type ToastType } from "../../hooks/useToast";
import { cn } from "../../lib/cn";

interface ToastItem extends Required<Pick<ToastPayload, "message" | "type">> {
  id: string;
  title?: string;
}

const STYLE_MAP: Record<ToastType, { border: string; iconBg: string; text: string }> = {
  success: {
    border: "border-emerald-200 bg-white",
    iconBg: "bg-emerald-100 text-emerald-700",
    text: "text-emerald-950",
  },
  error: {
    border: "border-red-200 bg-white",
    iconBg: "bg-red-100 text-red-700",
    text: "text-red-950",
  },
  warning: {
    border: "border-amber-200 bg-white",
    iconBg: "bg-amber-100 text-amber-700",
    text: "text-amber-950",
  },
  info: {
    border: "border-forest/20 bg-white",
    iconBg: "bg-forest/10 text-forest",
    text: "text-ink",
  },
};

function ToastIcon({ type }: { type: ToastType }) {
  switch (type) {
    case "success":
      return <CheckCircle2 className="h-4 w-4" aria-hidden="true" />;
    case "error":
      return <AlertCircle className="h-4 w-4" aria-hidden="true" />;
    case "warning":
      return <AlertTriangle className="h-4 w-4" aria-hidden="true" />;
    case "info":
      return <Info className="h-4 w-4" aria-hidden="true" />;
  }
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    ({ title, message, type = "info", durationMs = 4000 }: ToastPayload) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, title, message, type }]);

      if (durationMs > 0) {
        window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
      }

      return id;
    },
    [dismissToast]
  );

  const value = useMemo(
    () => ({
      pushToast,
      dismissToast,
      toast: {
        success: (message: string, title?: string) =>
          pushToast({ type: "success", message, title }),
        error: (message: string, title?: string) => pushToast({ type: "error", message, title }),
        info: (message: string, title?: string) => pushToast({ type: "info", message, title }),
        warning: (message: string, title?: string) =>
          pushToast({ type: "warning", message, title }),
      },
    }),
    [pushToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        {toasts.map((item) => {
          const styles = STYLE_MAP[item.type];
          return (
            <div
              key={item.id}
              role={item.type === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg",
                styles.border
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                  styles.iconBg
                )}
              >
                <ToastIcon type={item.type} />
              </span>

              <div className={cn("min-w-0 flex-1 text-xs", styles.text)}>
                {item.title && <p className="font-bold">{item.title}</p>}
                <p className={cn("leading-relaxed", item.title && "mt-0.5 text-ink-muted")}>
                  {item.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                aria-label="Dismiss notification"
                className="rounded-md p-1 text-ink-muted transition-colors hover:bg-oat hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
