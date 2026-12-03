import { cn } from "../../lib/cn";

export type SkeletonVariant = "text" | "rect" | "circle";

export interface SkeletonProps {
  variant?: SkeletonVariant;
  className?: string;
}

export function Skeleton({ variant = "rect", className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse bg-oat-warm",
        variant === "circle" && "rounded-full",
        variant === "text" && "h-4 rounded-md",
        variant === "rect" && "rounded-xl",
        className
      )}
    />
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "overflow-hidden rounded-2xl border border-forest/10 bg-white p-4 shadow-sm",
        className
      )}
    >
      <Skeleton className="aspect-[4/3] w-full" />
      <div className="mt-4 space-y-2.5">
        <Skeleton variant="text" className="w-1/3" />
        <Skeleton variant="text" className="h-5 w-3/4" />
        <Skeleton variant="text" className="w-full" />
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-forest/10 pt-3">
        <Skeleton variant="text" className="h-5 w-20" />
        <Skeleton className="h-8 w-24 rounded-lg" />
      </div>
    </div>
  );
}
