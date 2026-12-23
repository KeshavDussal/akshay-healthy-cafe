import { Clock, Flame, Minus, Plus, Sparkles } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import type { Product } from "../types/storefront";
import DietBadge from "./DietBadge";
import FavoriteButton from "./FavoriteButton";

interface SwiggyMenuItemRowProps {
  product: Product;
}

export default function SwiggyMenuItemRow({ product }: SwiggyMenuItemRowProps) {
  const { cart, addItem, updateQuantity } = useCart();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [expandedDesc, setExpandedDesc] = useState(false);

  const defaultVariant =
    product.variants.find((v) => v.isDefault && v.isAvailable) ??
    product.variants.find((v) => v.isAvailable) ??
    product.variants[0];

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

  const isCustomisable = product.variants.length > 1 || product.addons.length > 0;

  // Track quantity across all cart configurations for this product
  const matchingCartItems = cart.items.filter((item) => item.productId === product.id);
  const totalInCartQty = matchingCartItems.reduce((sum, item) => sum + item.quantity, 0);

  // Exact matching entry for default configuration (or last added config for decrement)
  const defaultCartMatch =
    matchingCartItems.find(
      (item) => item.variantId === (defaultVariant?.id ?? null) && item.addons.length === 0
    ) ?? matchingCartItems[matchingCartItems.length - 1];

  const handleAddOne = async () => {
    if (!product.isAvailable || busy) return;
    setBusy(true);
    try {
      await addItem({
        productId: product.id,
        variantId: defaultVariant?.id ?? null,
        addonIds: [],
        quantity: 1,
      });
      if (totalInCartQty === 0) {
        toast.success(
          `${product.name}${defaultVariant ? ` (${defaultVariant.label})` : ""} added.`
        );
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not add item.");
    } finally {
      setBusy(false);
    }
  };

  const handleStep = async (delta: 1 | -1) => {
    if (busy) return;
    if (delta === 1) {
      if (defaultCartMatch) {
        setBusy(true);
        try {
          const itemRef =
            cart.mode === "authenticated" ? defaultCartMatch.id : defaultCartMatch.key;
          await updateQuantity(itemRef, defaultCartMatch.quantity + 1);
        } catch (err: unknown) {
          toast.error(err instanceof Error ? err.message : "Could not update quantity.");
        } finally {
          setBusy(false);
        }
      } else {
        await handleAddOne();
      }
      return;
    }

    if (!defaultCartMatch) return;
    setBusy(true);
    try {
      const itemRef = cart.mode === "authenticated" ? defaultCartMatch.id : defaultCartMatch.key;
      await updateQuantity(itemRef, Math.max(0, defaultCartMatch.quantity - 1));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update quantity.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="flex items-start justify-between gap-4 border-b border-forest/10 py-5 last:border-b-0">
      {/* Left Side: Dish Details */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <DietBadge dietType={product.dietType} />
            {product.isBestseller && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-terracotta">
                <Flame className="h-3.5 w-3.5 fill-terracotta text-terracotta" aria-hidden="true" />
                Bestseller
              </span>
            )}
            {product.isTodaysSpecial && (
              <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                Special
              </span>
            )}
          </div>
          <FavoriteButton productId={product.id} productName={product.name} />
        </div>

        <h3 className="mt-1.5 text-base font-bold leading-snug text-ink sm:text-lg">
          <Link to={`/products/${product.slug}`} className="hover:text-forest">
            {product.name}
          </Link>
        </h3>

        <div className="mt-1 flex flex-wrap items-baseline gap-2">
          <span className="text-sm font-extrabold text-ink sm:text-base">₹{sellingPrice}</span>
          {hasDiscount && (
            <>
              <span className="text-xs text-ink-muted line-through">₹{originalPrice}</span>
              <span className="text-[11px] font-bold text-emerald-700">{discountPct}% OFF</span>
            </>
          )}
          {defaultVariant && (
            <span className="text-[11px] text-ink-muted">· {defaultVariant.label}</span>
          )}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-ink-muted">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3 text-forest" aria-hidden="true" />
            {product.prepTimeMins} mins
          </span>
          {product.calories !== null && <span>· {product.calories} kcal</span>}
          {product.proteinGrams !== null && <span>· {product.proteinGrams}g protein</span>}
          {product.isAvailable &&
            product.dailyStockLimit !== null &&
            (product.remainingStockToday ?? product.dailyStockLimit) > 0 && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  (product.remainingStockToday ?? product.dailyStockLimit) <= 5
                    ? "bg-terracotta/15 text-terracotta"
                    : "bg-amber-50 text-amber-900"
                }`}
              >
                {(product.remainingStockToday ?? product.dailyStockLimit) <= 5
                  ? `Only ${product.remainingStockToday ?? product.dailyStockLimit} left`
                  : `${product.remainingStockToday ?? product.dailyStockLimit} in today's batch`}
              </span>
            )}
        </div>

        <p
          className={`mt-2 text-xs leading-relaxed text-ink-muted ${
            expandedDesc ? "" : "line-clamp-2"
          }`}
        >
          {product.description}
        </p>
        {product.description.length > 85 && (
          <button
            type="button"
            onClick={() => setExpandedDesc((prev) => !prev)}
            className="mt-0.5 text-[11px] font-bold text-ink-muted hover:text-forest"
          >
            {expandedDesc ? "less" : "...more"}
          </button>
        )}
      </div>

      {/* Right Side: Swiggy Thumbnail + Floating ADD / Stepper */}
      <div className="flex w-28 shrink-0 flex-col items-center sm:w-32">
        <div className="relative w-full pb-3">
          <Link
            to={`/products/${product.slug}`}
            className="block aspect-square w-full overflow-hidden rounded-2xl border border-forest/10 bg-oat-warm shadow-sm"
          >
            <img
              src={product.imageUrl}
              alt={product.name}
              loading="lazy"
              className={`h-full w-full object-cover ${
                !product.isAvailable ? "opacity-50 grayscale" : ""
              }`}
            />
          </Link>

          {/* Overlapping Swiggy ADD / Stepper Pill */}
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
            {!product.isAvailable ? (
              <span className="inline-flex h-8 w-24 items-center justify-center rounded-xl border border-gray-200 bg-white text-[11px] font-bold uppercase text-ink-muted shadow">
                Sold Out
              </span>
            ) : totalInCartQty > 0 ? (
              <div className="inline-flex h-9 w-24 items-center justify-between rounded-xl border border-emerald-600 bg-white px-1.5 text-emerald-700 shadow-md">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStep(-1)}
                  aria-label={`Remove one ${product.name}`}
                  className="flex h-7 w-7 items-center justify-center rounded-lg font-bold transition hover:bg-emerald-50 disabled:opacity-50"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="text-sm font-extrabold">{totalInCartQty}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStep(1)}
                  aria-label={`Add one more ${product.name}`}
                  className="flex h-7 w-7 items-center justify-center rounded-lg font-bold transition hover:bg-emerald-50 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAddOne()}
                aria-label={`Add ${product.name} to cart`}
                className="inline-flex h-9 w-24 items-center justify-center gap-1 rounded-xl border border-emerald-600/30 bg-white text-sm font-extrabold uppercase tracking-wide text-emerald-700 shadow-md transition hover:bg-emerald-50 active:scale-95 disabled:opacity-50"
              >
                {busy ? "..." : "ADD"}
              </button>
            )}
          </div>
        </div>

        {isCustomisable && (
          <Link
            to={`/products/${product.slug}`}
            className="mt-0.5 text-[10px] font-medium text-ink-muted hover:text-forest"
          >
            Customisable
          </Link>
        )}
      </div>
    </article>
  );
}
