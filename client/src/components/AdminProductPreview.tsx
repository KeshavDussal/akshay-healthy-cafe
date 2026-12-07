import { Clock, Flame, Package, Sparkles, Utensils } from "lucide-react";
import DietBadge from "./DietBadge";
import type { AdminAddonInput, AdminVariantInput } from "../types/adminProducts";
import type { DietType } from "../types/storefront";

export interface ProductPreviewData {
  name: string;
  categoryName: string;
  description: string;
  ingredients: string[];
  dietType: DietType;
  imageUrl: string;
  basePrice: number;
  discountedPrice: number | null;
  isActive: boolean;
  isAvailable: boolean;
  isTodaysSpecial: boolean;
  isBestseller: boolean;
  dailyStockLimit: number | null;
  prepTimeMins: number;
  preparationNote: string | null;
  calories: number | null;
  proteinGrams: number | null;
  variants: AdminVariantInput[];
  addons: AdminAddonInput[];
}

export default function AdminProductPreview({ data }: { data: ProductPreviewData }) {
  const defaultVariant =
    data.variants.find((v) => v.isDefault && v.isAvailable) ??
    data.variants.find((v) => v.isAvailable) ??
    data.variants[0];

  const sellingPrice =
    defaultVariant?.discountedPrice ??
    defaultVariant?.price ??
    data.discountedPrice ??
    data.basePrice;
  const originalPrice = defaultVariant?.price ?? data.basePrice;
  const hasDiscount = originalPrice > 0 && sellingPrice < originalPrice;
  const discountPct = hasDiscount
    ? Math.round(((originalPrice - sellingPrice) / originalPrice) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Status Alert */}
      {(!data.isActive || !data.isAvailable) && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
          {!data.isActive
            ? "Hidden from storefront (Product is Deactivated)."
            : "Shown as 'Sold Out Today' on storefront."}
        </div>
      )}

      {/* Storefront Card Preview + Full Product Breakdown */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        {/* Card Preview */}
        <div className="md:col-span-5">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
            Menu Card Appearance
          </p>
          <article className="overflow-hidden rounded-2xl border border-forest/15 bg-white shadow-sm">
            <div className="relative aspect-[4/3] w-full bg-oat-warm">
              {data.imageUrl ? (
                <img
                  src={data.imageUrl}
                  alt={data.name || "Product preview"}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-ink-muted">
                  No image selected
                </div>
              )}

              <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                {data.isTodaysSpecial && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-terracotta px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Today&apos;s Special
                  </span>
                )}
                {data.isBestseller && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-forest px-2.5 py-0.5 text-[11px] font-semibold text-oat">
                    <Flame className="h-3 w-3" aria-hidden="true" />
                    Bestseller
                  </span>
                )}
              </div>

              {hasDiscount && (
                <span className="absolute right-3 top-3 rounded-md bg-white/95 px-2 py-0.5 text-xs font-bold text-terracotta shadow-sm">
                  {discountPct}% OFF
                </span>
              )}

              {!data.isAvailable && (
                <div className="absolute inset-0 flex items-center justify-center bg-ink/55">
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-bold uppercase text-ink">
                    Sold Out Today
                  </span>
                </div>
              )}
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <DietBadge dietType={data.dietType} />
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                  {data.categoryName || "Category"}
                </span>
              </div>
              <h4 className="mt-2 font-display text-lg font-bold text-ink">
                {data.name || "Untitled Dish"}
              </h4>
              <p className="mt-1 line-clamp-2 text-xs text-ink-muted">
                {data.description || "Product description preview..."}
              </p>

              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-display text-xl font-bold text-forest">₹{sellingPrice}</span>
                {hasDiscount && (
                  <span className="text-xs text-ink-muted line-through">₹{originalPrice}</span>
                )}
              </div>
            </div>
          </article>
        </div>

        {/* Detail Specifications Preview */}
        <div className="space-y-4 md:col-span-7">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Full Product Details
          </p>

          <div className="rounded-2xl border border-forest/15 bg-oat/50 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-4 text-ink-muted">
              <span className="inline-flex items-center gap-1 font-semibold text-ink">
                <Clock className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                {data.prepTimeMins} mins prep
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-ink">
                <Package className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                Daily Limit:{" "}
                {data.dailyStockLimit !== null
                  ? `${data.dailyStockLimit} portions/day`
                  : "Unlimited"}
              </span>
              {data.calories !== null && <span>{data.calories} kcal</span>}
              {data.proteinGrams !== null && <span>{data.proteinGrams}g protein</span>}
            </div>

            {data.preparationNote && (
              <p className="rounded-xl bg-white px-3 py-2 text-ink">
                <strong>Kitchen Note:</strong> {data.preparationNote}
              </p>
            )}

            <div>
              <p className="flex items-center gap-1 font-bold text-ink">
                <Utensils className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                Ingredients ({data.ingredients.length})
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {data.ingredients.length === 0 ? (
                  <span className="text-ink-muted">No ingredients listed yet.</span>
                ) : (
                  data.ingredients.map((ing) => (
                    <span
                      key={ing}
                      className="rounded-full border border-forest/15 bg-white px-2.5 py-0.5 text-[11px] font-medium text-ink"
                    >
                      {ing}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div>
              <p className="font-bold text-ink">Portion Variants ({data.variants.length})</p>
              {data.variants.length === 0 ? (
                <p className="mt-1 text-ink-muted">
                  Uses single base selling price (₹{data.discountedPrice ?? data.basePrice}).
                </p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {data.variants.map((v, i) => {
                    const effective = v.discountedPrice ?? v.price;
                    return (
                      <div
                        key={`${v.label}-${i}`}
                        className={`rounded-xl border px-3 py-1.5 ${
                          v.isAvailable
                            ? v.isDefault
                              ? "border-forest bg-forest/10 text-forest"
                              : "border-forest/15 bg-white text-ink"
                            : "border-red-200 bg-red-50 text-red-700 line-through"
                        }`}
                      >
                        <span className="font-semibold">{v.label}</span> · ₹{effective}
                        {v.isDefault ? " (Default)" : ""}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <p className="font-bold text-ink">Optional Add-ons ({data.addons.length})</p>
              {data.addons.length === 0 ? (
                <p className="mt-1 text-ink-muted">No add-ons configured.</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {data.addons.map((a, i) => (
                    <span
                      key={`${a.name}-${i}`}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 ${
                        a.isAvailable
                          ? "border-forest/15 bg-white text-ink"
                          : "border-red-200 bg-red-50 text-red-700 line-through"
                      }`}
                    >
                      <DietBadge dietType={a.dietType} />
                      {a.name} (+₹{a.price})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
