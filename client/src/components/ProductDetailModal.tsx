import { Check, Clock, Minus, Plus, ShoppingBag, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Product } from "../types/storefront";
import DietBadge from "./DietBadge";

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
}

export default function ProductDetailModal({ product, onClose }: ProductDetailModalProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState<number>(1);
  const [previewNotice, setPreviewNotice] = useState<string>("");

  useEffect(() => {
    if (!product) return;
    const defaultVariant =
      product.variants.find((v) => v.isDefault) ?? product.variants[0];
    setSelectedVariantId(defaultVariant?.id ?? "");
    setSelectedAddonIds([]);
    setQuantity(1);
    setPreviewNotice("");
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [product, onClose]);

  if (!product) return null;

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];

  const variantUnitPrice =
    selectedVariant?.discountedPrice ??
    selectedVariant?.price ??
    product.discountedPrice ??
    product.basePrice;

  const variantOriginalPrice = selectedVariant?.price ?? product.basePrice;

  const addonsTotal = product.addons
    .filter((a) => selectedAddonIds.includes(a.id))
    .reduce((sum, a) => sum + a.price, 0);

  const unitTotal = variantUnitPrice + addonsTotal;
  const grandTotal = unitTotal * quantity;

  const toggleAddon = (addonId: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const handlePreviewSelection = () => {
    const variantText = selectedVariant ? ` (${selectedVariant.label})` : "";
    setPreviewNotice(
      `Configured ${quantity}x ${product.name}${variantText} — ₹${grandTotal}. Persistent Cart & Checkout will be enabled in the next feature.`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-oat shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-ink shadow transition hover:bg-forest hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid md:grid-cols-12">
          <div className="relative aspect-[4/3] bg-oat-warm md:col-span-5 md:aspect-auto">
            <img
              src={product.imageUrl}
              alt={product.name}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="p-6 sm:p-7 md:col-span-7">
            <div className="flex flex-wrap items-center gap-2.5">
              <DietBadge dietType={product.dietType} showLabel />
              <span className="rounded-full bg-oat-warm px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                {product.category.name}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  product.isAvailable
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {product.isAvailable ? "Available Today" : "Currently Unavailable"}
              </span>
            </div>

            <h2
              id="product-modal-title"
              className="mt-3 font-display text-2xl font-semibold text-ink sm:text-3xl"
            >
              {product.name}
            </h2>

            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {product.description}
            </p>

            {/* Nutrition & Prep Highlights */}
            <div className="mt-4 flex flex-wrap gap-3 rounded-xl border border-forest/10 bg-white px-4 py-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                <Clock className="h-3.5 w-3.5 text-terracotta" />
                Prep: {product.prepTimeMins} mins
              </span>
              {product.calories && (
                <span className="font-medium text-ink">
                  Energy: <strong>{product.calories} kcal</strong>
                </span>
              )}
              {product.proteinGrams && (
                <span className="font-medium text-ink">
                  Protein: <strong>{product.proteinGrams}g</strong>
                </span>
              )}
            </div>

            {/* Ingredients */}
            <div className="mt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Clean Ingredients
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {product.ingredients.map((ingredient) => (
                  <span
                    key={ingredient}
                    className="rounded-md border border-forest/10 bg-white px-2.5 py-1 text-xs font-medium text-ink"
                  >
                    {ingredient}
                  </span>
                ))}
              </div>
            </div>

            {/* Variants Selector */}
            {product.variants.length > 0 && (
              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Choose Portion / Pack Size
                </h3>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {product.variants.map((variant) => {
                    const active = variant.id === selectedVariant?.id;
                    const vPrice = variant.discountedPrice ?? variant.price;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        disabled={!variant.isAvailable}
                        onClick={() => setSelectedVariantId(variant.id)}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                          active
                            ? "border-forest bg-forest text-oat"
                            : "border-forest/15 bg-white text-ink hover:border-forest"
                        }`}
                      >
                        <span className="font-medium">{variant.label}</span>
                        <span className="font-bold">₹{vPrice}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add-ons */}
            {product.addons.length > 0 && (
              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Optional Add-ons &amp; Customizations
                </h3>
                <div className="mt-2 space-y-2">
                  {product.addons.map((addon) => {
                    const checked = selectedAddonIds.includes(addon.id);
                    return (
                      <label
                        key={addon.id}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition ${
                          checked
                            ? "border-forest bg-forest/5"
                            : "border-forest/10 bg-white hover:border-forest/30"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAddon(addon.id)}
                            className="h-4 w-4 accent-forest"
                          />
                          <DietBadge dietType={addon.dietType} />
                          <span className="font-medium text-ink">{addon.name}</span>
                        </span>
                        <span className="font-semibold text-forest">+₹{addon.price}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity & Action Bar */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-forest/15 pt-5">
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center rounded-lg border border-forest/20 bg-white">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-2.5 text-ink hover:text-forest"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-[2rem] text-center text-sm font-bold">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    className="p-2.5 text-ink hover:text-forest"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-bold text-forest">₹{grandTotal}</span>
                    {variantUnitPrice < variantOriginalPrice && (
                      <span className="text-xs text-ink-muted line-through">
                        ₹{(variantOriginalPrice + addonsTotal) * quantity}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={!product.isAvailable}
                onClick={handlePreviewSelection}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-oat transition hover:bg-forest-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" />
                {product.isAvailable ? "Confirm Selection" : "Unavailable"}
              </button>
            </div>

            {previewNotice && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>{previewNotice}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
