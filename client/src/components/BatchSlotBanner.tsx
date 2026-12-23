import { Clock, Flame } from "lucide-react";
import { useEffect, useState } from "react";
import { computeLiveBatchStatus } from "../lib/storeTiming";
import type { DeliveryConfig } from "../types/storefront";

interface BatchSlotBannerProps {
  config: DeliveryConfig | null | undefined;
  variant?: "inline" | "pill";
}

export default function BatchSlotBanner({ config, variant = "inline" }: BatchSlotBannerProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const status = computeLiveBatchStatus(config, now);

  if (variant === "pill") {
    return (
      <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-forest/15 bg-oat/75 px-3 py-1.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-forest">
          <Clock className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
          <span>{status.headline}</span>
        </span>
        {status.countdownText && (
          <span className="rounded-md bg-terracotta/15 px-2 py-0.5 font-mono text-[11px] font-bold text-terracotta">
            {status.countdownText}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest/15 bg-white px-3.5 py-2 text-xs shadow-sm">
      <div className="flex items-center gap-2">
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
            status.isKitchenOpen ? "bg-terracotta/15 text-terracotta" : "bg-forest/10 text-forest"
          }`}
        >
          {status.isKitchenOpen ? (
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </span>
        <div>
          <span className="font-bold text-ink">{status.headline}</span>
          <span className="ml-1.5 text-ink-muted">· {status.sublabel}</span>
        </div>
      </div>

      {status.countdownText && (
        <span className="inline-flex items-center gap-1 rounded-full bg-forest px-2.5 py-0.5 font-mono text-[11px] font-bold text-oat">
          <Clock className="h-3 w-3 text-terracotta" aria-hidden="true" />
          {status.countdownText}
        </span>
      )}
    </div>
  );
}
