import { CheckCircle2, Clock, Flame, Leaf, Plus, Sparkles } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import type { Product } from "../types/storefront";
import DietBadge from "./DietBadge";
import FavoriteButton from "./FavoriteButton";

interface ProductCardProps {
  product: Product;
  onSelect?: (product: Product) => void;
}

export default function ProductCard({ product, onSelect }: ProductCardProps) {
  const { addItem } = useCart();
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);

  const defaultVariant =
    product.variants.find((v) => v.isDefault && v.isAvailable) ??
    product.variants.find((v) => v.isAvailable) ??
    product.variants[0];

  const handleQuickAdd = async () => {
    if (!product.isAvailable || adding) return;
    setAdding(true);
    try {
      await addItem({
        productId: product.id,
        variantId: defaultVariant?.id ?? null,
        addonIds: [],
        quantity: 1,
      });
      toast.success(
        `${product.name}${defaultVariant ? ` (${defaultVariant.label})` : ""} added to cart.`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not add item to cart.");
    } finally {
      setAdding(false);
    }
  };

  const sellingPrice =
    defaultVariant?.discountedPrice ??
    defaultVariant?.price ??
    product.discountedPrice ??
    product.basePrice;

  const originalPrice = defaultVariant?.price ?? product.basePrice;
  const hasDiscount = sellingPrice < originalPrice;
  const discountPct = hasDiscount
    ? Math.round(((originalPrice - sellingPrice) / originalPrice) * 100)
    : 0;

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-forest/10 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-md">
      <Link
        to={`/products/${product.slug}`}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-oat-warm"
      >
        <img
          src={product.imageUrl}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.isTodaysSpecial && (
            <span className="inline-flex items-center gap-1 rounded-full bg-terracotta px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Today&apos;s Special
            </span>
          )}
          {product.isBestseller && (
            <span className="inline-flex items-center gap-1 rounded-full bg-forest px-2.5 py-1 text-[11px] font-semibold text-oat shadow-sm">
              <Flame className="h-3 w-3" aria-hidden="true" />
              Bestseller
            </span>
          )}
        </div>

        {hasDiscount && (
          <span className="absolute right-3 top-3 rounded-md bg-white/95 px-2 py-1 text-xs font-bold text-terracotta shadow-sm">
            {discountPct}% OFF
          </span>
        )}

        {!product.isAvailable && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/55 backdrop-blur-[1px]">
            <span className="rounded-full bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-ink">
              Sold Out Today
            </span>
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <DietBadge dietType={product.dietType} showLabel />
            <span className="text-xs font-medium text-ink-muted">· {product.category.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
              <Clock className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
              {product.prepTimeMins}m
            </span>
            <FavoriteButton productId={product.id} productName={product.name} />
          </div>
        </div>

        <h3 className="mt-2.5 font-display text-xl font-semibold leading-snug text-ink">
          <Link to={`/products/${product.slug}`} className="transition hover:text-forest">
            {product.name}
          </Link>
        </h3>

        <p className="mt-1.5 line-clamp-2 text-sm text-ink-muted">{product.description}</p>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {product.isAvailable && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Available
            </span>
          )}
          {product.isAvailable &&
            product.dailyStockLimit !== null &&
            (() => {
              const remaining = product.remainingStockToday ?? product.dailyStockLimit;
              if (remaining <= 0) return null;
              return (
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                    remaining <= 5
                      ? "bg-terracotta/15 text-terracotta"
                      : "bg-amber-50 text-amber-900"
                  }`}
                >
                  <Flame className="h-3 w-3" aria-hidden="true" />
                  {remaining <= 5 ? `Only ${remaining} left today` : `${remaining} left in batch`}
                </span>
              );
            })()}
          {(product.calories !== null || product.proteinGrams !== null) && (
            <span className="inline-flex items-center gap-1 rounded-md bg-forest/10 px-2 py-0.5 text-[11px] font-semibold text-forest">
              <Leaf className="h-3 w-3" aria-hidden="true" />
              {[
                product.calories !== null ? `${product.calories} kcal` : null,
                product.proteinGrams !== null ? `${product.proteinGrams}g protein` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
          {product.ingredients.slice(0, 2).map((ing) => (
            <span
              key={ing}
              className="rounded-md bg-oat px-2 py-0.5 text-[11px] font-medium text-ink-muted"
            >
              {ing}
            </span>
          ))}
          {product.ingredients.length > 2 && (
            <span className="rounded-md bg-oat px-2 py-0.5 text-[11px] font-medium text-ink-muted">
              +{product.ingredients.length - 2} more
            </span>
          )}
        </div>

        {product.variants.length > 0 && (
          <p className="mt-3 text-xs text-ink-muted">
            Options:{" "}
            <span className="font-medium text-ink">
              {product.variants.map((v) => v.label).join(" · ")}
            </span>
          </p>
        )}

        <div className="mt-auto flex items-center justify-between border-t border-forest/10 pt-4">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold text-forest">₹{sellingPrice}</span>
            {hasDiscount && (
              <span className="text-xs text-ink-muted line-through">₹{originalPrice}</span>
            )}
            {defaultVariant && (
              <span className="text-xs text-ink-muted">/ {defaultVariant.label}</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {product.isAvailable && (
              <button
                type="button"
                disabled={adding}
                onClick={() => void handleQuickAdd()}
                className="inline-flex items-center gap-1 rounded-lg bg-forest px-3 py-2 text-xs font-semibold text-oat transition hover:bg-forest-dark disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {adding ? "Adding..." : "Add"}
              </button>
            )}

            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(product)}
                className="rounded-lg border border-forest bg-forest/5 px-3 py-2 text-xs font-semibold text-forest transition hover:bg-forest hover:text-oat"
              >
                {product.isAvailable ? "Details" : "Unavailable"}
              </button>
            ) : (
              <Link
                to={`/products/${product.slug}`}
                className="rounded-lg border border-forest bg-forest/5 px-3 py-2 text-xs font-semibold text-forest transition hover:bg-forest hover:text-oat"
              >
                {product.isAvailable ? "Details" : "Unavailable"}
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
