import { Heart, Plus, RefreshCw, Search, Trash2, Utensils } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import CustomerAccountHeader from "../components/CustomerAccountHeader";
import DietBadge from "../components/DietBadge";
import { Button, Container, EmptyState, SkeletonCard } from "../components/ui";
import { useCart } from "../hooks/useCart";
import { useFavorites } from "../hooks/useFavorites";
import { useToast } from "../hooks/useToast";
import type { Product } from "../types/storefront";

export default function FavoritesPage() {
  const { items, loading, refreshFavorites, removeFavorite, isToggling } = useFavorites();
  const { addItem } = useCart();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [addingId, setAddingId] = useState<string | null>(null);

  useEffect(() => {
    void refreshFavorites();
  }, [refreshFavorites]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (fav) =>
        fav.product.name.toLowerCase().includes(q) ||
        fav.product.category.name.toLowerCase().includes(q)
    );
  }, [items, search]);

  const handleQuickAdd = async (product: Product) => {
    if (!product.isAvailable || addingId) return;
    const defaultVariant =
      product.variants.find((v) => v.isDefault && v.isAvailable) ??
      product.variants.find((v) => v.isAvailable) ??
      product.variants[0];

    setAddingId(product.id);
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
      setAddingId(null);
    }
  };

  return (
    <div className="bg-oat py-10 sm:py-12">
      <Container size="xl">
        <CustomerAccountHeader />

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink">
              Saved Favourites ({items.length})
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Your go-to healthy dishes—reorder in one click or remove items anytime.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {items.length > 0 && (
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter favourites..."
                  aria-label="Filter favourite dishes"
                  className="rounded-xl border border-forest/15 bg-white py-2 pl-9 pr-3 text-sm text-ink focus:border-forest focus:outline-none"
                />
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void refreshFavorites()}
            >
              Refresh
            </Button>
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <SkeletonCard key={n} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-forest/10 bg-white p-8 shadow-sm">
            <EmptyState
              icon={<Heart className="h-7 w-7 text-terracotta" />}
              title="No favourite dishes saved yet"
              description="Tap the heart icon on any dish in the menu to save your go-to breakfasts, pizzas, smoothies, or salads here."
              action={
                <Link to="/menu">
                  <Button variant="primary" leftIcon={<Utensils className="h-4 w-4" />}>
                    Explore Menu
                  </Button>
                </Link>
              }
            />
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-forest/10 bg-white p-8 text-center shadow-sm">
            <p className="text-sm font-medium text-ink-muted">
              No saved favourites matched &ldquo;{search}&rdquo;.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => setSearch("")}
            >
              Clear Filter
            </Button>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map(({ id, product }) => {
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

              return (
                <article
                  key={id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-forest/10 bg-white shadow-sm"
                >
                  <Link
                    to={`/products/${product.slug}`}
                    className="relative block aspect-[4/3] w-full overflow-hidden bg-oat-warm"
                  >
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="h-full w-full object-cover transition duration-300 hover:scale-105"
                    />
                    {!product.isAvailable && (
                      <div className="absolute inset-0 flex items-center justify-center bg-ink/55">
                        <span className="rounded-full bg-white px-3 py-1 text-xs font-bold uppercase text-ink">
                          Sold Out Today
                        </span>
                      </div>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <DietBadge dietType={product.dietType} showLabel />
                        <span className="text-xs font-medium text-ink-muted">
                          · {product.category.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isToggling(product.id)}
                        onClick={() => void removeFavorite(product.id, product.name)}
                        aria-label={`Remove ${product.name} from favourites`}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>

                    <h3 className="mt-2.5 font-display text-xl font-semibold text-ink">
                      <Link to={`/products/${product.slug}`} className="hover:text-forest">
                        {product.name}
                      </Link>
                    </h3>
                    <p className="mt-1 line-clamp-2 text-sm text-ink-muted">
                      {product.description}
                    </p>

                    <div className="mt-auto flex items-center justify-between border-t border-forest/10 pt-4">
                      <div className="flex items-baseline gap-2">
                        <span className="text-lg font-bold text-forest">₹{sellingPrice}</span>
                        {hasDiscount && (
                          <span className="text-xs text-ink-muted line-through">
                            ₹{originalPrice}
                          </span>
                        )}
                        {defaultVariant && (
                          <span className="text-xs text-ink-muted">/ {defaultVariant.label}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {product.isAvailable && (
                          <button
                            type="button"
                            disabled={addingId === product.id}
                            onClick={() => void handleQuickAdd(product)}
                            className="inline-flex items-center gap-1 rounded-lg bg-forest px-3 py-2 text-xs font-semibold text-oat transition hover:bg-forest-dark disabled:opacity-60"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            {addingId === product.id ? "Adding..." : "Add"}
                          </button>
                        )}
                        <Link
                          to={`/products/${product.slug}`}
                          className="rounded-lg border border-forest/20 px-3 py-2 text-xs font-semibold text-forest transition hover:bg-forest hover:text-oat"
                        >
                          View
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Container>
    </div>
  );
}
