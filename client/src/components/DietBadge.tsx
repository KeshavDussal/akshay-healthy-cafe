import type { DietType } from "../types/storefront";

interface DietBadgeProps {
  dietType: DietType;
  showLabel?: boolean;
}

export default function DietBadge({ dietType, showLabel = false }: DietBadgeProps) {
  const isVeg = dietType === "VEG";
  return (
    <span
      className="inline-flex items-center gap-1.5"
      title={isVeg ? "Vegetarian" : "Non-Vegetarian"}
      aria-label={isVeg ? "Vegetarian" : "Non-Vegetarian"}
    >
      <span
        className={`flex h-4 w-4 items-center justify-center rounded-[3px] border-2 ${
          isVeg ? "border-emerald-700" : "border-red-700"
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${isVeg ? "bg-emerald-700" : "bg-red-700"}`}
        />
      </span>
      {showLabel && (
        <span
          className={`text-xs font-semibold ${
            isVeg ? "text-emerald-800" : "text-red-800"
          }`}
        >
          {isVeg ? "Pure Veg" : "Non-Veg"}
        </span>
      )}
    </span>
  );
}
