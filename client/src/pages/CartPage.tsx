import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DietBadge from "../components/DietBadge";
import {
  Button,
  ConfirmDialog,
  Container,
  EmptyState,
  ErrorState,
  Skeleton,
} from "../components/ui";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { fetchCartUpsells } from "../lib/api";
import type { CartUpsellsResponse, Product } from "../types/storefront";

const MAX_QUANTITY = 20;

export default function CartPage() {
  const { isAuthenticated } = useAuth();
  const {
    cart,
    loading,
    mutating,
    error,
    refreshCart,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
    acknowledgePriceChanges,
  } = useCart();
  const { toast } = useToast();

  const [busyItemKey, setBusyItemKey] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [upsells, setUpsells] = useState<CartUpsellsResponse | null>(null);
  const [addingUpsellId, setAddingUpsellId] = useState<string | null>(null);

  useEffect(() => {
    fetchCartUpsells()
      .then(setUpsells)
      .catch(() => undefined);
  }, []);

  const handleQuickAddUpsell = async (product: Product) => {
    const defaultVariant =
      product.variants.find((v) => v.isDefault && v.isAvailable) ??
      product.variants.find((v) => v.isAvailable) ??
      product.variants[0];
    setAddingUpsellId(product.id);
    try {
      await addItem({
        productId: product.id,
        variantId: defaultVariant?.id ?? null,
        addonIds: [],
        quantity: 1,
      });
      toast.success(`${product.name} added to your cart.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not add item.");
    } finally {
      setAddingUpsellId(null);
    }
  };

  const handleQuantityUpdate = async (key: string, nextQuantity: number) => {
    setBusyItemKey(key);
    try {
      await updateQuantity(key, nextQuantity);
      if (nextQuantity === 0) {
        toast.info("Item removed from your cart.");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update item quantity.");
    } finally {
      setBusyItemKey(null);
    }
  };

  const handleRemoveItem = async (key: string, name: string) => {
    setBusyItemKey(key);
    try {
      await removeItem(key);
      toast.info(`${name} removed from cart.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not remove item.");
    } finally {
      setBusyItemKey(null);
    }
  };

  const handleClearCart = async () => {
    try {
      await clearCart();
      setConfirmClearOpen(false);
      toast.info("Shopping cart cleared.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not clear shopping cart.");
    }
  };

  const handleAcknowledgePrices = async () => {
    try {
      await acknowledgePriceChanges();
      toast.success("Updated menu prices confirmed.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not confirm updated prices.");
    }
  };

  if (loading) {
    return (
      <div className="bg-oat py-10 sm:py-14">
        <Container size="lg">
          <Skeleton className="h-9 w-56" />
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <Skeleton className="h-36 rounded-2xl" />
              <Skeleton className="h-36 rounded-2xl" />
            </div>
            <div className="lg:col-span-4">
              <Skeleton className="h-64 rounded-2xl" />
            </div>
          </div>
        </Container>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-oat py-12">
        <Container size="md">
          <ErrorState title="Could not load shopping cart" message={error} onRetry={refreshCart} />
        </Container>
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="bg-oat py-14">
        <Container size="md">
          <EmptyState
            icon={<ShoppingBag className="h-7 w-7" aria-hidden="true" />}
            title="Your Shopping Cart Is Empty"
            description="Explore our freshly prepared home-kitchen breakfasts, healthy pizzas, shakes, and roasted snacks to build your meal."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Link to="/menu">
                  <Button variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                    Browse Full Menu
                  </Button>
                </Link>
                <Link to="/categories">
                  <Button variant="outline">View Categories</Button>
                </Link>
              </div>
            }
          />
        </Container>
      </div>
    );
  }

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="lg">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-forest/10 pb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-forest/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-forest">
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              {isAuthenticated ? "Saved Customer Cart" : "Guest Cart"}
            </span>
            <h1 className="mt-2 font-display text-3xl font-bold text-ink">Shopping Cart</h1>
            <p className="mt-1 text-sm text-ink-muted">
              {cart.totalQuantity} available item{cart.totalQuantity === 1 ? "" : "s"} across{" "}
              {cart.itemCount} line{cart.itemCount === 1 ? "" : "s"} · verified against live menu
              prices
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              disabled={mutating}
              onClick={() => void refreshCart()}
            >
              Re-verify Prices
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-red-700 hover:bg-red-50 hover:text-red-800"
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              disabled={mutating}
              onClick={() => setConfirmClearOpen(true)}
            >
              Clear Cart
            </Button>
          </div>
        </div>

        {/* Price Change Notice Banner */}
        {cart.hasPriceChanges && (
          <div
            role="status"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-950"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <div>
                <p className="font-bold">Menu prices changed since you added items</p>
                <p className="text-xs text-amber-900">
                  Your cart totals below automatically reflect the latest verified kitchen prices.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={mutating}
              onClick={handleAcknowledgePrices}
            >
              Acknowledge New Prices
            </Button>
          </div>
        )}

        {/* Unavailable Items Warning Banner */}
        {cart.hasUnavailableItems && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <div>
              <p className="font-bold">
                {cart.unavailableItemCount} item{cart.unavailableItemCount === 1 ? "" : "s"} in your
                cart {cart.unavailableItemCount === 1 ? "is" : "are"} currently unavailable
              </p>
              <p className="text-xs text-red-800">
                Unavailable dishes or portion options are excluded from your subtotal and can be
                removed below.
              </p>
            </div>
          </div>
        )}

        {/* Live Free-Delivery & Coupon Milestone Bar + Quick-Add Upsells */}
        {(() => {
          const freeThreshold = upsells?.delivery.freeDeliveryThreshold ?? 499;
          const deliveryFee = upsells?.delivery.deliveryFee ?? 35;
          const coupons = upsells?.activeCoupons ?? [];
          const nextUnmetCoupon = coupons.find((c) => cart.subtotal < c.minOrderAmount) ?? null;
          const bestUnlockedCoupon =
            [...coupons].reverse().find((c) => cart.subtotal >= c.minOrderAmount) ?? null;

          const activeTarget = nextUnmetCoupon
            ? {
                kind: "coupon" as const,
                threshold: nextUnmetCoupon.minOrderAmount,
                code: nextUnmetCoupon.code,
                label:
                  nextUnmetCoupon.discountType === "PERCENTAGE"
                    ? `${nextUnmetCoupon.discountValue}% Off`
                    : `₹${nextUnmetCoupon.discountValue} Off`,
              }
            : {
                kind: "delivery" as const,
                threshold: freeThreshold,
                code: null,
                label: `Free Delivery (save ₹${deliveryFee})`,
              };

          const remaining = Math.max(0, activeTarget.threshold - cart.subtotal);
          const progressPct = Math.min(
            100,
            Math.round((cart.subtotal / Math.max(1, activeTarget.threshold)) * 100)
          );
          const freeDeliveryRemaining = Math.max(0, freeThreshold - cart.subtotal);

          const inCartProductIds = new Set(cart.items.map((item) => item.productId));
          const quickAdds = (upsells?.suggestions ?? [])
            .filter((p) => !inCartProductIds.has(p.id) && p.isAvailable)
            .slice(0, 4);

          return (
            <section
              aria-label="Unlock free delivery and coupon rewards"
              className="mt-6 rounded-2xl border border-forest/15 bg-white p-4 shadow-sm sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-ink">
                  {freeDeliveryRemaining === 0 ? (
                    <>
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-emerald-700"
                        aria-hidden="true"
                      />
                      <span>
                        Free Delivery unlocked!
                        {bestUnlockedCoupon
                          ? ` Coupon ${bestUnlockedCoupon.code} also ready at checkout.`
                          : ""}
                      </span>
                    </>
                  ) : remaining > 0 && activeTarget.kind === "coupon" ? (
                    <>
                      <Sparkles className="h-4 w-4 shrink-0 text-terracotta" aria-hidden="true" />
                      <span>
                        Add <strong className="text-terracotta">₹{remaining}</strong> more to unlock{" "}
                        <strong className="font-mono text-forest">{activeTarget.code}</strong> (
                        {activeTarget.label})
                      </span>
                    </>
                  ) : (
                    <>
                      <Truck className="h-4 w-4 shrink-0 text-terracotta" aria-hidden="true" />
                      <span>
                        Add <strong className="text-terracotta">₹{freeDeliveryRemaining}</strong>{" "}
                        more to unlock <strong>Free Delivery (₹{freeThreshold})</strong>
                      </span>
                    </>
                  )}
                </div>

                {activeTarget.kind === "coupon" && freeDeliveryRemaining > 0 && (
                  <span className="text-xs font-medium text-ink-muted">
                    Free delivery at ₹{freeThreshold}
                  </span>
                )}
              </div>

              <div
                className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-oat-warm"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    freeDeliveryRemaining === 0
                      ? "bg-emerald-600"
                      : "bg-gradient-to-r from-forest via-terracotta to-terracotta"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {quickAdds.length > 0 && (
                <div className="mt-4 border-t border-forest/10 pt-3.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    1-Tap Quick Add · Complete Your Healthy Meal
                  </p>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {quickAdds.map((sug) => {
                      const defVar =
                        sug.variants.find((v) => v.isDefault && v.isAvailable) ??
                        sug.variants.find((v) => v.isAvailable) ??
                        sug.variants[0];
                      const price =
                        defVar?.discountedPrice ??
                        defVar?.price ??
                        sug.discountedPrice ??
                        sug.basePrice;
                      const isAdding = addingUpsellId === sug.id;

                      return (
                        <div
                          key={sug.id}
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-forest/10 bg-oat/55 p-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <img
                              src={sug.imageUrl}
                              alt={sug.name}
                              className="h-10 w-10 shrink-0 rounded-lg object-cover"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-ink">{sug.name}</p>
                              <p className="text-[11px] font-semibold text-forest">
                                ₹{price}
                                {defVar ? ` · ${defVar.label}` : ""}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={mutating || isAdding}
                            onClick={() => void handleQuickAddUpsell(sug)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-forest px-2.5 py-1.5 text-[11px] font-bold text-oat transition hover:bg-forest-dark disabled:opacity-50"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            {isAdding ? "..." : "Add"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          );
        })()}

        {/* Main Grid: Items List + Summary */}
        <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
          {/* Items Column */}
          <div className="space-y-4 lg:col-span-8">
            {cart.items.map((item) => {
              const targetKey = isAuthenticated ? item.id : item.key;
              const isItemBusy = busyItemKey === targetKey;
              const hasItemDiscount = item.isAvailable && item.unitPrice < item.unitOriginalPrice;

              return (
                <article
                  key={targetKey}
                  className={`flex flex-col gap-4 rounded-2xl border bg-white p-4 shadow-sm sm:flex-row sm:p-5 ${
                    !item.isAvailable
                      ? "border-red-200 bg-red-50/30"
                      : item.priceChanged
                        ? "border-amber-300"
                        : "border-forest/15"
                  }`}
                >
                  <Link
                    to={item.productSlug ? `/products/${item.productSlug}` : "/menu"}
                    className="h-28 w-full shrink-0 overflow-hidden rounded-xl bg-oat-warm sm:h-28 sm:w-28"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      className="h-full w-full object-cover"
                    />
                  </Link>

                  <div className="flex flex-1 flex-col justify-between">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <DietBadge dietType={item.dietType} />
                          <span className="text-xs font-medium text-ink-muted">
                            {item.categoryName}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                            <Clock className="h-3 w-3 text-terracotta" aria-hidden="true" />~
                            {item.prepTimeMins}m
                          </span>
                        </div>

                        <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                          <Link
                            to={item.productSlug ? `/products/${item.productSlug}` : "/menu"}
                            className="hover:text-forest"
                          >
                            {item.productName}
                          </Link>
                        </h2>

                        {item.variantLabel && (
                          <p className="mt-0.5 text-xs font-medium text-ink-muted">
                            Portion:{" "}
                            <span className="font-semibold text-ink">{item.variantLabel}</span>
                          </p>
                        )}

                        {item.addons.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {item.addons.map((addon) => (
                              <span
                                key={addon.id}
                                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                  addon.isAvailable
                                    ? "bg-oat text-ink"
                                    : "bg-red-100 text-red-700 line-through"
                                }`}
                              >
                                + {addon.name} (₹{addon.price})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Unit & Line Pricing */}
                      <div className="text-left sm:text-right">
                        {item.isAvailable ? (
                          <>
                            <p className="text-lg font-bold text-forest">₹{item.lineTotal}</p>
                            <p className="text-xs text-ink-muted">
                              ₹{item.unitPrice} each
                              {hasItemDiscount && (
                                <span className="ml-1.5 line-through">
                                  ₹{item.unitOriginalPrice}
                                </span>
                              )}
                            </p>
                            {item.lineSavings > 0 && (
                              <p className="text-[11px] font-semibold text-emerald-700">
                                Save ₹{item.lineSavings}
                              </p>
                            )}
                          </>
                        ) : (
                          <span className="inline-block rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-800">
                            Unavailable
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Item-level Status Notices */}
                    {item.priceChanged && (
                      <p className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        Price {item.priceChangeDirection}: was ₹{item.previousUnitPrice}, now ₹
                        {item.unitPrice}
                      </p>
                    )}

                    {!item.isAvailable && item.unavailableReason && (
                      <p className="mt-2 rounded-lg bg-red-100 px-2.5 py-1.5 text-xs font-medium text-red-800">
                        {item.unavailableReason}
                      </p>
                    )}

                    {/* Controls: Stepper + Remove */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-forest/10 pt-3">
                      <div className="inline-flex items-center rounded-xl border border-forest/20 bg-oat/70 p-0.5">
                        <button
                          type="button"
                          disabled={mutating || isItemBusy}
                          onClick={() => void handleQuantityUpdate(targetKey, item.quantity - 1)}
                          aria-label={`Decrease quantity of ${item.productName}`}
                          className="rounded-lg p-1.5 text-forest transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span
                          className="w-9 text-center text-sm font-bold text-ink"
                          aria-live="polite"
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={
                            mutating ||
                            isItemBusy ||
                            !item.isAvailable ||
                            item.quantity >= MAX_QUANTITY
                          }
                          onClick={() => void handleQuantityUpdate(targetKey, item.quantity + 1)}
                          aria-label={`Increase quantity of ${item.productName}`}
                          className="rounded-lg p-1.5 text-forest transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={mutating || isItemBusy}
                        onClick={() => void handleRemoveItem(targetKey, item.productName)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Cart Summary Sidebar */}
          <aside className="rounded-3xl border border-forest/15 bg-white p-6 shadow-sm lg:col-span-4 lg:sticky lg:top-24">
            <h2 className="font-display text-2xl font-semibold text-ink">Cart Summary</h2>

            <div className="mt-5 space-y-3 border-b border-forest/10 pb-4 text-sm">
              <div className="flex items-center justify-between text-ink-muted">
                <span>Available Items ({cart.totalQuantity} qty)</span>
                <span className="font-semibold text-ink">₹{cart.originalSubtotal}</span>
              </div>

              {cart.totalSavings > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Kitchen Discount
                  </span>
                  <span className="font-semibold">-₹{cart.totalSavings}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 text-base font-bold text-ink">
                <span>Cart Subtotal</span>
                <span className="text-2xl text-forest">₹{cart.subtotal}</span>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl bg-oat/75 p-3 text-xs text-ink-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
              <span>
                All prices and dish availability are verified directly by our kitchen server. Select
                your delivery address and preferred time slot at checkout.
              </span>
            </div>

            {!isAuthenticated && (
              <div className="mt-4 rounded-xl border border-forest/15 bg-forest/5 p-3.5 text-xs text-ink">
                <p className="font-semibold text-forest">Save your cart across devices</p>
                <p className="mt-1 text-ink-muted">
                  Sign in or create an account to automatically sync these guest cart items to your
                  profile.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <Link
                    to="/login?redirect=/cart"
                    className="rounded-lg bg-forest px-3 py-1.5 font-semibold text-oat hover:bg-forest-dark"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register?redirect=/cart"
                    className="rounded-lg border border-forest/25 bg-white px-3 py-1.5 font-semibold text-forest hover:border-forest"
                  >
                    Register
                  </Link>
                </div>
              </div>
            )}

            <div className="mt-5 space-y-2.5">
              <Link to="/checkout">
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  disabled={cart.hasUnavailableItems || cart.availableItemCount === 0}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Proceed to Checkout · ₹{cart.subtotal}
                </Button>
              </Link>
              <Link to="/menu" className="block">
                <Button variant="outline" fullWidth>
                  Add More Items
                </Button>
              </Link>
            </div>
          </aside>
        </div>
      </Container>

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => !mutating && setConfirmClearOpen(false)}
        onConfirm={() => void handleClearCart()}
        tone="danger"
        loading={mutating}
        title="Clear Shopping Cart?"
        description="This will remove all items from your shopping cart. You can always add dishes again from the menu."
        confirmLabel="Clear Cart"
      />
    </div>
  );
}
