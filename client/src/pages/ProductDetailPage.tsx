import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Leaf,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import DietBadge from "../components/DietBadge";
import FavoriteButton from "../components/FavoriteButton";
import ProductCard from "../components/ProductCard";
import SeoHead from "../components/SeoHead";
import { BrandLoader, Button, Container, ErrorState, Skeleton } from "../components/ui";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import { ApiError, fetchProductBySlug, fetchProducts, validateProductSelection } from "../lib/api";
import { buildBreadcrumbSchema, buildProductSchema } from "../lib/seo";
import type { Product, ValidatedSelectionResponse } from "../types/storefront";

const MAX_QUANTITY = 20;

export default function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { toast } = useToast();
  const { addItem } = useCart();
  const { settings } = useWebsiteSettings();

  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState<number>(1);

  const [serverQuote, setServerQuote] = useState<ValidatedSelectionResponse | null>(null);
  const [validatingPrice, setValidatingPrice] = useState(false);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  const [submittingCart, setSubmittingCart] = useState(false);
  const [confirmedSelection, setConfirmedSelection] = useState<ValidatedSelectionResponse | null>(
    null
  );

  const loadProduct = useCallback(() => {
    if (!slug) {
      setError("Product slug is missing.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setConfirmedSelection(null);
    setSelectionError(null);
    setServerQuote(null);

    fetchProductBySlug(slug)
      .then((item) => {
        setProduct(item);
        const defaultAvailableVariant =
          item.variants.find((v) => v.isDefault && v.isAvailable) ??
          item.variants.find((v) => v.isAvailable);
        setSelectedVariantId(defaultAvailableVariant?.id ?? "");
        setSelectedAddonIds([]);
        setQuantity(1);

        fetchProducts({ category: item.category.slug, limit: 4 })
          .then((res) => {
            setRelatedProducts(res.items.filter((p) => p.id !== item.id).slice(0, 3));
          })
          .catch(() => {
            setRelatedProducts([]);
          });
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 404) {
          setError("This dish is unavailable or no longer on the menu.");
        } else {
          setError(err instanceof Error ? err.message : "Failed to load product details.");
        }
        setProduct(null);
      })
      .finally(() => setLoading(false));
  }, [slug]);

  useEffect(() => {
    loadProduct();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [loadProduct]);

  const selectedVariant = useMemo(() => {
    if (!product) return undefined;
    return product.variants.find((v) => v.id === selectedVariantId);
  }, [product, selectedVariantId]);

  const hasVariants = (product?.variants.length ?? 0) > 0;
  const hasAvailableVariant = useMemo(
    () => (product?.variants ?? []).some((v) => v.isAvailable),
    [product]
  );

  // Sync authoritative server-side price & availability validation whenever configuration changes
  useEffect(() => {
    if (!product || !product.isAvailable) return;
    if (hasVariants && !selectedVariant) return;

    let cancelled = false;
    setValidatingPrice(true);
    setSelectionError(null);

    validateProductSelection(product.slug, {
      variantId: selectedVariant?.id,
      addonIds: selectedAddonIds,
      quantity,
    })
      .then((res) => {
        if (!cancelled) {
          setServerQuote(res);
          setSelectionError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSelectionError(
            err instanceof Error ? err.message : "Unable to verify this configuration."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setValidatingPrice(false);
      });

    return () => {
      cancelled = true;
    };
  }, [product, hasVariants, selectedVariant, selectedAddonIds, quantity]);

  const fallbackPricing = useMemo(() => {
    if (!product) {
      return {
        variantOriginalPrice: 0,
        variantPrice: 0,
        addonsTotal: 0,
        unitOriginalPrice: 0,
        unitPrice: 0,
        totalOriginalPrice: 0,
        totalPrice: 0,
        totalSavings: 0,
      };
    }

    const variantOriginalPrice = selectedVariant ? selectedVariant.price : product.basePrice;
    const variantPrice = selectedVariant
      ? (selectedVariant.discountedPrice ?? selectedVariant.price)
      : (product.discountedPrice ?? product.basePrice);

    const addonsTotal = product.addons
      .filter((addon) => addon.isAvailable && selectedAddonIds.includes(addon.id))
      .reduce((sum, addon) => sum + addon.price, 0);

    const unitOriginalPrice = variantOriginalPrice + addonsTotal;
    const unitPrice = variantPrice + addonsTotal;
    const totalOriginalPrice = unitOriginalPrice * quantity;
    const totalPrice = unitPrice * quantity;
    const totalSavings = Math.max(0, totalOriginalPrice - totalPrice);

    return {
      variantOriginalPrice,
      variantPrice,
      addonsTotal,
      unitOriginalPrice,
      unitPrice,
      totalOriginalPrice,
      totalPrice,
      totalSavings,
    };
  }, [product, selectedVariant, selectedAddonIds, quantity]);

  const activePricing = serverQuote?.pricing ?? fallbackPricing;
  const hasDiscount = activePricing.variantPrice < activePricing.variantOriginalPrice;
  const discountPct = hasDiscount
    ? Math.round(
        ((activePricing.variantOriginalPrice - activePricing.variantPrice) /
          activePricing.variantOriginalPrice) *
          100
      )
    : 0;

  const toggleAddon = (addonId: string, isAvailable: boolean) => {
    if (!isAvailable) return;
    setConfirmedSelection(null);
    setSelectedAddonIds((prev) =>
      prev.includes(addonId) ? prev.filter((id) => id !== addonId) : [...prev, addonId]
    );
  };

  const handleSelectVariant = (variantId: string, isAvailable: boolean) => {
    if (!isAvailable) return;
    setConfirmedSelection(null);
    setSelectedVariantId(variantId);
  };

  const handleQuantityChange = (next: number) => {
    setConfirmedSelection(null);
    setQuantity(Math.min(MAX_QUANTITY, Math.max(1, next)));
  };

  const handleAddToCart = async () => {
    if (!product || !product.isAvailable) return;
    if (hasVariants && (!selectedVariant || !selectedVariant.isAvailable)) {
      toast.error("Please choose an available portion size.");
      return;
    }

    setSubmittingCart(true);
    setSelectionError(null);
    try {
      const validated = await validateProductSelection(product.slug, {
        variantId: selectedVariant?.id,
        addonIds: selectedAddonIds,
        quantity,
      });
      await addItem({
        productId: product.id,
        variantId: validated.selectedVariant?.id ?? null,
        addonIds: validated.selectedAddons.map((a) => a.id),
        quantity: validated.quantity,
      });
      setServerQuote(validated);
      setConfirmedSelection(validated);
      toast.success(
        `Added ${validated.quantity}× ${validated.product.name} to cart (₹${validated.pricing.totalPrice})`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not add this configuration to your cart.";
      setSelectionError(msg);
      toast.error(msg);
    } finally {
      setSubmittingCart(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-oat py-8 sm:py-12">
        <Container>
          <div className="mb-6 flex items-center justify-between gap-4">
            <Skeleton className="h-5 w-48" />
            <BrandLoader compact label="Loading dish details..." />
          </div>
          <div className="mt-8 grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <Skeleton className="aspect-[4/3] w-full rounded-3xl" />
              <div className="mt-4 grid grid-cols-3 gap-3">
                <Skeleton className="h-20 rounded-2xl" />
                <Skeleton className="h-20 rounded-2xl" />
                <Skeleton className="h-20 rounded-2xl" />
              </div>
            </div>
            <div className="space-y-4 lg:col-span-6">
              <Skeleton className="h-7 w-40" />
              <Skeleton className="h-12 w-3/4" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-32 w-full rounded-2xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          </div>
        </Container>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="bg-oat py-12">
        <Container>
          <ErrorState
            title="Dish Not Found"
            message={error ?? "We couldn't find the item you're looking for."}
            onRetry={loadProduct}
          />
          <div className="mt-6 flex justify-center">
            <Link to="/menu">
              <Button variant="secondary" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                Back to Full Menu
              </Button>
            </Link>
          </div>
        </Container>
      </div>
    );
  }

  const canAddToCart =
    product.isAvailable &&
    (!hasVariants || (Boolean(selectedVariant) && selectedVariant!.isAvailable)) &&
    !selectionError;

  return (
    <div className="bg-oat py-8 sm:py-12">
      <SeoHead
        title={`${product.name} — ${product.category.name} | ${settings.cafeName} Pune`}
        description={`${product.description} Order fresh in Pune from ${settings.cafeName}.`}
        canonicalPath={`/products/${product.slug}`}
        ogType="product"
        image={product.imageUrl}
        keywords={`${product.name} Pune, ${product.category.name} Pune, ${product.ingredients.slice(0, 4).join(", ")}, healthy food Pune`}
        structuredData={[
          buildProductSchema(product, settings),
          buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Menu", path: "/menu" },
            { name: product.category.name, path: `/menu?category=${product.category.slug}` },
            { name: product.name, path: `/products/${product.slug}` },
          ]),
        ]}
      />
      <Container>
        {/* Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-muted"
        >
          <Link to="/" className="hover:text-forest">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link to="/menu" className="hover:text-forest">
            Menu
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            to={`/menu?category=${encodeURIComponent(product.category.slug)}`}
            className="hover:text-forest"
          >
            {product.category.name}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-semibold text-ink" aria-current="page">
            {product.name}
          </span>
        </nav>

        <div className="mt-4">
          <Link
            to={`/menu?category=${encodeURIComponent(product.category.slug)}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest transition hover:text-terracotta"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to {product.category.name}
          </Link>
        </div>

        {/* Main 2-Column Product Details */}
        <div className="mt-6 grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Image, Badges, Nutrition & Preparation Info */}
          <div className="lg:col-span-6 lg:sticky lg:top-24">
            <div className="relative overflow-hidden rounded-3xl border border-forest/10 bg-oat-warm shadow-md">
              <div className="aspect-[4/3] w-full">
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="absolute left-4 top-4 flex flex-wrap gap-2">
                {product.isTodaysSpecial && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-terracotta px-3 py-1 text-xs font-semibold text-white shadow-sm">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Today&apos;s Special
                  </span>
                )}
                {product.isBestseller && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-forest px-3 py-1 text-xs font-semibold text-oat shadow-sm">
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    Bestseller
                  </span>
                )}
              </div>

              {hasDiscount && (
                <span className="absolute right-4 top-4 rounded-lg bg-white/95 px-2.5 py-1 text-xs font-bold text-terracotta shadow-sm">
                  {discountPct}% OFF
                </span>
              )}

              {!product.isAvailable && (
                <div className="absolute inset-0 flex items-center justify-center bg-ink/55 backdrop-blur-[1px]">
                  <span className="rounded-full bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink">
                    Sold Out Today
                  </span>
                </div>
              )}
            </div>

            {/* Preparation & Nutrition Highlights */}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-forest/10 bg-white p-3.5 shadow-sm">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  <Clock className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                  Prep Time
                </div>
                <p className="mt-1 text-base font-bold text-ink">~{product.prepTimeMins} mins</p>
                <p className="text-[11px] text-ink-muted">Cooked fresh to order</p>
              </div>

              {product.calories !== null && (
                <div className="rounded-2xl border border-forest/10 bg-white p-3.5 shadow-sm">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    <Flame className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                    Energy
                  </div>
                  <p className="mt-1 text-base font-bold text-ink">{product.calories} kcal</p>
                  <p className="text-[11px] text-ink-muted">Per standard serve</p>
                </div>
              )}

              {product.proteinGrams !== null && (
                <div className="rounded-2xl border border-forest/10 bg-white p-3.5 shadow-sm">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    <Leaf className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    Protein
                  </div>
                  <p className="mt-1 text-base font-bold text-ink">{product.proteinGrams}g</p>
                  <p className="text-[11px] text-ink-muted">Clean whole-food protein</p>
                </div>
              )}
            </div>

            {/* Configured Preparation Note */}
            {(product.preparationNote || product.dailyStockLimit) && (
              <div className="mt-4 rounded-2xl border border-forest/15 bg-forest/5 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-forest">
                  <ChefHat className="h-4 w-4 text-terracotta" aria-hidden="true" />
                  Kitchen Preparation Details
                </div>
                {product.preparationNote && (
                  <p className="mt-1.5 text-sm leading-relaxed text-ink">
                    {product.preparationNote}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-3 text-xs font-medium text-ink-muted">
                  <span>Freshly prepared in {product.prepTimeMins} mins after confirmation</span>
                  {product.dailyStockLimit !== null && (
                    <span>· Daily batch cap: {product.dailyStockLimit} portions</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Configuration, Ingredients & Server-Validated Pricing */}
          <div className="space-y-6 lg:col-span-6">
            <div className="rounded-3xl border border-forest/10 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <DietBadge dietType={product.dietType} showLabel />
                  <span className="rounded-full bg-oat px-3 py-1 text-xs font-semibold text-forest">
                    {product.category.name}
                  </span>
                </div>
                {product.isAvailable ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Available Fresh Today
                    </span>
                    {product.dailyStockLimit !== null &&
                      (product.remainingStockToday ?? product.dailyStockLimit) > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-terracotta/15 px-3 py-1 text-xs font-bold text-terracotta">
                          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                          {(product.remainingStockToday ?? product.dailyStockLimit) <= 5
                            ? `Only ${product.remainingStockToday ?? product.dailyStockLimit} left in today's batch`
                            : `${product.remainingStockToday ?? product.dailyStockLimit} of ${product.dailyStockLimit} left today`}
                        </span>
                      )}
                  </div>
                ) : (
                  <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                    Currently Unavailable
                  </span>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
                <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
                  {product.name}
                </h1>
                <FavoriteButton
                  productId={product.id}
                  productName={product.name}
                  variant="button"
                />
              </div>

              {/* Price Display */}
              <div className="mt-4 flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-bold text-forest">
                  ₹{activePricing.variantPrice}
                </span>
                {hasDiscount && (
                  <>
                    <span className="text-lg text-ink-muted line-through">
                      ₹{activePricing.variantOriginalPrice}
                    </span>
                    <span className="rounded-md bg-terracotta/10 px-2.5 py-0.5 text-xs font-bold text-terracotta">
                      Save ₹{activePricing.variantOriginalPrice - activePricing.variantPrice} (
                      {discountPct}% OFF)
                    </span>
                  </>
                )}
                {selectedVariant && (
                  <span className="text-sm font-medium text-ink-muted">
                    for {selectedVariant.label}
                  </span>
                )}
              </div>

              <p className="mt-4 text-sm leading-relaxed text-ink-muted sm:text-base">
                {product.description}
              </p>

              {/* Ingredients */}
              <div className="mt-6 border-t border-forest/10 pt-5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-forest">
                  Key Ingredients
                </h2>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {product.ingredients.map((ingredient) => (
                    <span
                      key={ingredient}
                      className="rounded-full border border-forest/10 bg-oat px-3 py-1 text-xs font-medium text-ink"
                    >
                      {ingredient}
                    </span>
                  ))}
                </div>
              </div>

              {/* Product Variants Selector */}
              {hasVariants && (
                <div className="mt-6 border-t border-forest/10 pt-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-forest">
                      Select Portion / Size
                    </h2>
                    {!hasAvailableVariant && (
                      <span className="text-xs font-semibold text-red-600">
                        All sizes unavailable today
                      </span>
                    )}
                  </div>

                  <div
                    className="mt-3 grid gap-2.5 sm:grid-cols-2"
                    role="radiogroup"
                    aria-label="Product portion variants"
                  >
                    {product.variants.map((variant) => {
                      const active = selectedVariant?.id === variant.id;
                      const variantEffective = variant.discountedPrice ?? variant.price;
                      const variantDiscounted = variantEffective < variant.price;

                      return (
                        <button
                          key={variant.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-disabled={!variant.isAvailable}
                          disabled={!variant.isAvailable}
                          onClick={() => handleSelectVariant(variant.id, variant.isAvailable)}
                          className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left text-sm transition ${
                            !variant.isAvailable
                              ? "cursor-not-allowed border-gray-200 bg-gray-100/80 text-gray-400"
                              : active
                                ? "border-forest bg-forest/5 ring-2 ring-forest/20"
                                : "border-forest/15 bg-white hover:border-forest/40"
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`font-semibold ${
                                  !variant.isAvailable ? "line-through text-gray-400" : "text-ink"
                                }`}
                              >
                                {variant.label}
                              </span>
                              {!variant.isAvailable && (
                                <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-600">
                                  Unavailable
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-right">
                            <span
                              className={`font-bold ${
                                !variant.isAvailable ? "text-gray-400" : "text-forest"
                              }`}
                            >
                              ₹{variantEffective}
                            </span>
                            {variantDiscounted && variant.isAvailable && (
                              <span className="ml-1.5 text-xs text-ink-muted line-through">
                                ₹{variant.price}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Optional Add-ons */}
              {product.addons.length > 0 && (
                <div className="mt-6 border-t border-forest/10 pt-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-forest">
                      Optional Add-ons
                    </h2>
                    <span className="text-xs text-ink-muted">Customize your meal</span>
                  </div>

                  <div className="mt-3 space-y-2">
                    {product.addons.map((addon) => {
                      const checked = selectedAddonIds.includes(addon.id);
                      return (
                        <button
                          key={addon.id}
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          aria-disabled={!addon.isAvailable}
                          disabled={!addon.isAvailable}
                          onClick={() => toggleAddon(addon.id, addon.isAvailable)}
                          className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                            !addon.isAvailable
                              ? "cursor-not-allowed border-gray-200 bg-gray-100/80 text-gray-400"
                              : checked
                                ? "border-terracotta bg-terracotta/5"
                                : "border-forest/15 bg-white hover:border-forest/35"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded border transition ${
                                !addon.isAvailable
                                  ? "border-gray-300 bg-gray-200 text-transparent"
                                  : checked
                                    ? "border-terracotta bg-terracotta text-white"
                                    : "border-forest/30 bg-white text-transparent"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <DietBadge dietType={addon.dietType} />
                            <span
                              className={`font-medium ${
                                !addon.isAvailable ? "line-through text-gray-400" : "text-ink"
                              }`}
                            >
                              {addon.name}
                            </span>
                            {!addon.isAvailable && (
                              <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-gray-600">
                                Unavailable
                              </span>
                            )}
                          </div>
                          <span
                            className={`font-semibold ${
                              !addon.isAvailable ? "text-gray-400" : "text-forest"
                            }`}
                          >
                            +₹{addon.price}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quantity & Total Configuration Summary */}
              <div className="mt-6 border-t border-forest/10 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-forest">
                      Quantity
                    </h2>
                    <p className="text-xs text-ink-muted">Up to {MAX_QUANTITY} per order item</p>
                  </div>

                  <div className="inline-flex items-center rounded-xl border border-forest/20 bg-oat/70 p-1">
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(quantity - 1)}
                      disabled={quantity <= 1}
                      aria-label="Decrease quantity"
                      className="rounded-lg p-2 text-forest transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span
                      className="w-10 text-center text-sm font-bold text-ink"
                      aria-live="polite"
                    >
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleQuantityChange(quantity + 1)}
                      disabled={quantity >= MAX_QUANTITY}
                      aria-label="Increase quantity"
                      className="rounded-lg p-2 text-forest transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Breakdown Box */}
                <div className="mt-5 rounded-2xl bg-oat-warm/80 p-4 text-sm">
                  <div className="flex items-center justify-between text-ink-muted">
                    <span>
                      Base / Portion {selectedVariant ? `(${selectedVariant.label})` : ""}
                    </span>
                    <span className="font-semibold text-ink">₹{activePricing.variantPrice}</span>
                  </div>

                  {activePricing.addonsTotal > 0 && (
                    <div className="mt-1.5 flex items-center justify-between text-ink-muted">
                      <span>Selected Add-ons</span>
                      <span className="font-semibold text-ink">+₹{activePricing.addonsTotal}</span>
                    </div>
                  )}

                  <div className="mt-1.5 flex items-center justify-between text-ink-muted">
                    <span>Quantity</span>
                    <span className="font-semibold text-ink">× {quantity}</span>
                  </div>

                  {activePricing.totalSavings > 0 && (
                    <div className="mt-1.5 flex items-center justify-between text-emerald-700">
                      <span>Discount Savings</span>
                      <span className="font-semibold">-₹{activePricing.totalSavings}</span>
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between border-t border-forest/10 pt-3">
                    <div>
                      <span className="font-bold text-ink">Total Price</span>
                      <p className="flex items-center gap-1 text-[11px] text-ink-muted">
                        <ShieldCheck className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                        {validatingPrice
                          ? "Verifying price with server..."
                          : serverQuote
                            ? "Server-verified configuration price"
                            : "Estimated price"}
                      </p>
                    </div>
                    <div className="text-right">
                      {activePricing.totalSavings > 0 && (
                        <span className="mr-2 text-xs text-ink-muted line-through">
                          ₹{activePricing.totalOriginalPrice}
                        </span>
                      )}
                      <span className="text-2xl font-bold text-forest">
                        ₹{activePricing.totalPrice}
                      </span>
                    </div>
                  </div>
                </div>

                {selectionError && (
                  <p
                    role="alert"
                    className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                  >
                    {selectionError}
                  </p>
                )}

                {/* Add to Cart CTA */}
                <div className="mt-5">
                  <Button
                    type="button"
                    size="lg"
                    fullWidth
                    disabled={!canAddToCart}
                    loading={submittingCart}
                    leftIcon={<ShoppingBag className="h-4 w-4" />}
                    onClick={handleAddToCart}
                  >
                    {product.isAvailable
                      ? `Add to Cart · ₹${activePricing.totalPrice}`
                      : "Currently Unavailable"}
                  </Button>
                </div>

                {/* Added-to-Cart Confirmation Card */}
                {confirmedSelection && (
                  <div
                    role="status"
                    className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900"
                  >
                    <div>
                      <p className="font-bold">
                        Added to Cart: {confirmedSelection.quantity}×{" "}
                        {confirmedSelection.product.name}
                        {confirmedSelection.selectedVariant
                          ? ` (${confirmedSelection.selectedVariant.label})`
                          : ""}
                      </p>
                      {confirmedSelection.selectedAddons.length > 0 && (
                        <p className="mt-1">
                          Add-ons: {confirmedSelection.selectedAddons.map((a) => a.name).join(", ")}
                        </p>
                      )}
                      <p className="mt-1 font-semibold">
                        Verified Total: ₹{confirmedSelection.pricing.totalPrice}
                      </p>
                    </div>
                    <Link
                      to="/cart"
                      className="inline-flex items-center gap-1 rounded-lg bg-forest px-3.5 py-2 text-xs font-semibold text-oat transition hover:bg-forest-dark"
                    >
                      View Cart →
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* More from this Category */}
        {relatedProducts.length > 0 && (
          <section className="mt-14 border-t border-forest/10 pt-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-terracotta">
                  Pair With Your Meal
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">
                  More from {product.category.name}
                </h2>
              </div>
              <Link
                to={`/menu?category=${encodeURIComponent(product.category.slug)}`}
                className="text-sm font-semibold text-forest hover:text-terracotta"
              >
                Explore all {product.category.name} →
              </Link>
            </div>

            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {relatedProducts.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}
      </Container>
    </div>
  );
}
