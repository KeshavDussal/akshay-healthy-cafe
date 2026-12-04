import { AlertCircle, Check, ChefHat, Clock, PackageCheck, Truck, XCircle } from "lucide-react";
import { ORDER_STATUS_META, formatOrderDateTime } from "../lib/orderDisplay";
import type { OrderStatus, OrderStatusHistoryEntry, OrderStatusStep } from "../types/order";

export interface OrderStatusStepperProps {
  currentStatus: OrderStatus;
  fulfillmentType: "DELIVERY" | "PICKUP";
  progressionSteps: OrderStatusStep[];
  statusHistory: OrderStatusHistoryEntry[];
  cancellationReason?: string | null;
  compact?: boolean;
}

const STEP_ORDER: Record<OrderStatus, number> = {
  PLACED: 0,
  ACCEPTED: 1,
  PREPARING: 2,
  READY_FOR_DELIVERY: 3,
  OUT_FOR_DELIVERY: 4,
  DELIVERED: 5,
  CANCELLED: -1,
  REJECTED: -1,
};

function renderStepIcon(status: OrderStatus, reached: boolean, isCurrent: boolean) {
  if (reached && !isCurrent) {
    return <Check className="h-4 w-4" aria-hidden="true" />;
  }
  switch (status) {
    case "PREPARING":
      return <ChefHat className="h-4 w-4" aria-hidden="true" />;
    case "READY_FOR_DELIVERY":
      return <PackageCheck className="h-4 w-4" aria-hidden="true" />;
    case "OUT_FOR_DELIVERY":
      return <Truck className="h-4 w-4" aria-hidden="true" />;
    case "DELIVERED":
      return <Check className="h-4 w-4" aria-hidden="true" />;
    default:
      return <Clock className="h-4 w-4" aria-hidden="true" />;
  }
}

export default function OrderStatusStepper({
  currentStatus,
  fulfillmentType,
  progressionSteps,
  statusHistory,
  cancellationReason,
  compact = false,
}: OrderStatusStepperProps) {
  const isStopped = currentStatus === "CANCELLED" || currentStatus === "REJECTED";
  const currentRank = STEP_ORDER[currentStatus] ?? 0;

  const historyByStatus = new Map<OrderStatus, OrderStatusHistoryEntry>();
  for (const entry of statusHistory) {
    historyByStatus.set(entry.status, entry);
  }

  if (isStopped) {
    const meta = ORDER_STATUS_META[currentStatus];
    return (
      <div
        role="status"
        className="rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3.5 text-red-950"
      >
        <div className="flex items-start gap-3">
          {currentStatus === "CANCELLED" ? (
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{meta.label}</p>
            <p className="mt-0.5 text-xs text-red-900">{cancellationReason || meta.summary}</p>
          </div>
        </div>
      </div>
    );
  }

  if (compact) {
    return (
      <div aria-label="Order progress">
        <div className="flex items-center gap-1.5">
          {progressionSteps.map((step) => {
            const stepRank = STEP_ORDER[step.status] ?? 0;
            const reached =
              fulfillmentType === "PICKUP" && step.status === "DELIVERED"
                ? currentStatus === "DELIVERED"
                : currentRank >= stepRank;
            return (
              <div
                key={step.status}
                title={step.label}
                className={`h-2 flex-1 rounded-full transition-colors ${
                  reached ? "bg-forest" : "bg-forest/15"
                }`}
              />
            );
          })}
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-ink-muted">
          <span>{ORDER_STATUS_META[currentStatus]?.label ?? currentStatus}</span>
          <span>
            Step {Math.max(1, progressionSteps.findIndex((s) => s.status === currentStatus) + 1)} of{" "}
            {progressionSteps.length}
          </span>
        </div>
      </div>
    );
  }

  return (
    <ol
      className={`grid grid-cols-1 gap-4 ${
        fulfillmentType === "PICKUP" ? "md:grid-cols-5" : "md:grid-cols-6"
      }`}
      aria-label="Order status progression"
    >
      {progressionSteps.map((step, index) => {
        const stepRank = STEP_ORDER[step.status] ?? index;
        const reached =
          fulfillmentType === "PICKUP" && step.status === "DELIVERED"
            ? currentStatus === "DELIVERED"
            : currentRank >= stepRank;
        const isCurrent = currentStatus === step.status;
        const historyEntry = historyByStatus.get(step.status);

        return (
          <li key={step.status} className="relative flex items-start gap-3 md:flex-col md:gap-2">
            <div className="flex items-center gap-2 md:w-full">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                  isCurrent
                    ? "border-terracotta bg-terracotta text-white shadow-sm ring-4 ring-terracotta/15"
                    : reached
                      ? "border-forest bg-forest text-oat"
                      : "border-forest/20 bg-oat text-ink-muted"
                }`}
              >
                {renderStepIcon(step.status, reached, isCurrent)}
              </span>
              {index < progressionSteps.length - 1 && (
                <div
                  className={`hidden h-0.5 flex-1 md:block ${
                    currentRank > stepRank ? "bg-forest" : "bg-forest/15"
                  }`}
                />
              )}
            </div>

            <div className="min-w-0">
              <p
                className={`text-xs font-bold ${
                  isCurrent ? "text-terracotta" : reached ? "text-ink" : "text-ink-muted"
                }`}
              >
                {step.label}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">{step.description}</p>
              {historyEntry && (
                <p className="mt-1 text-[10px] font-semibold text-forest">
                  {formatOrderDateTime(historyEntry.createdAt)}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
