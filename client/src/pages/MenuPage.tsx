import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  LayoutGrid,
  List,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import BatchSlotBanner from "../components/BatchSlotBanner";
import ProductCard from "../components/ProductCard";
import SeoHead from "../components/SeoHead";
import SwiggyMenuItemRow from "../components/SwiggyMenuItemRow";
import {
  BrandLoader,
  Button,
  Container,
  EmptyState,
  ErrorState,
  Modal,
  Pagination,
  SkeletonCard,
} from "../components/ui";
import { useCart } from "../hooks/useCart";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import { fetchCategories, fetchHome, fetchProducts } from "../lib/api";
import { buildBreadcrumbSchema, buildLocalAreaSummary } from "../lib/seo";
import type {
  CategorySummary,
  DeliveryConfig,
  DietType,
  PaginatedProductsResponse,
  Product,
  ProductSortOption,
} from "../types/storefront";

const SWIGGY_PAGE_LIMIT = 50;

const SORT_OPTIONS: { value: ProductSortOption; label: string }[] = [
  { value: "category", label: "Recommended" },
  { value: "popular", label: "Most Popular" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
];

export default function MenuPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { cart } = useCart();
  const { settings } = useWebsiteSettings();
  const [kitchenConfig, setKitchenConfig] = useState<DeliveryConfig | null>(null);

  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginatedProductsResponse["pagination"]>({
    page: 1,
    limit: SWIGGY_PAGE_LIMIT,
    totalItems: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>(
    searchParams.get("category") ?? "all"
  );
  const [dietFilter, setDietFilter] = useState<DietType | "">(
    (searchParams.get("diet") as DietType) ?? ""
  );
  const [specialOnly, setSpecialOnly] = useState<boolean>(searchParams.get("special") === "true");
  const [bestsellerOnly, setBestsellerOnly] = useState<boolean>(
    searchParams.get("bestseller") === "true"
  );
  const [sortOption, setSortOption] = useState<ProductSortOption>(
    (searchParams.get("sort") as ProductSortOption) ?? "category"
  );
  const [searchText, setSearchText] = useState<string>(searchParams.get("search") ?? "");
  const [currentPage, setCurrentPage] = useState<number>(
    Math.max(1, Number(searchParams.get("page") ?? "1") || 1)
  );

  // Collapsible category accordions + Swiggy Floating MENU drawer state
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [menuDrawerOpen, setMenuDrawerOpen] = useState(false);
  const [desktopViewMode, setDesktopViewMode] = useState<"GRID" | "LIST">("GRID");

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch(() => undefined);
    fetchHome()
      .then((res) => setKitchenConfig(res.deliveryConfig))
      .catch(() => undefined);
  }, []);

  const loadProducts = useCallback(() => {
    setLoading(true);
    setError(null);

    return fetchProducts({
      category: selectedCategory,
      diet: dietFilter,
      search: searchText,
      special: specialOnly,
      bestseller: bestsellerOnly,
      sort: sortOption,
      page: currentPage,
      limit: SWIGGY_PAGE_LIMIT,
    })
      .then((res) => {
        setProducts(res.items);
        setPagination(res.pagination);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load menu.");
      })
      .finally(() => setLoading(false));
  }, [
    selectedCategory,
    dietFilter,
    searchText,
    specialOnly,
    bestsellerOnly,
    sortOption,
    currentPage,
  ]);

  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (selectedCategory !== "all") nextParams.set("category", selectedCategory);
    if (dietFilter) nextParams.set("diet", dietFilter);
    if (specialOnly) nextParams.set("special", "true");
    if (bestsellerOnly) nextParams.set("bestseller", "true");
    if (sortOption !== "category") nextParams.set("sort", sortOption);
    if (searchText.trim()) nextParams.set("search", searchText.trim());
    if (currentPage > 1) nextParams.set("page", String(currentPage));
    setSearchParams(nextParams, { replace: true });

    const timer = window.setTimeout(() => {
      void loadProducts();
    }, 150);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    selectedCategory,
    dietFilter,
    specialOnly,
    bestsellerOnly,
    sortOption,
    searchText,
    currentPage,
    setSearchParams,
    loadProducts,
  ]);

  const resetFilters = () => {
    setSelectedCategory("all");
    setDietFilter("");
    setSpecialOnly(false);
    setBestsellerOnly(false);
    setSortOption("category");
    setSearchText("");
    setCurrentPage(1);
  };

  const shouldGroupByCategory = selectedCategory === "all" && sortOption === "category";

  const groupedSections = useMemo(() => {
    if (!shouldGroupByCategory) return [];

    const groups = new Map<
      string,
      { id: string; name: string; slug: string; description?: string | null; items: Product[] }
    >();

    for (const product of products) {
      const catId = product.category.id;
      const existing = groups.get(catId);
      if (existing) {
        existing.items.push(product);
      } else {
        groups.set(catId, {
          id: catId,
          name: product.category.name,
          slug: product.category.slug,
          description: product.category.description,
          items: [product],
        });
      }
    }

    return Array.from(groups.values());
  }, [products, shouldGroupByCategory]);

  const toggleSection = (catId: string) => {
    setCollapsedCategories((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  const handleCategoryJump = (slug: string) => {
    setMenuDrawerOpen(false);
    if (selectedCategory !== "all" || sortOption !== "category") {
      setSelectedCategory(slug);
      setCurrentPage(1);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const matchedGroup = groupedSections.find((g) => g.slug === slug);
    if (matchedGroup) {
      setCollapsedCategories((prev) => ({ ...prev, [matchedGroup.id]: false }));
      window.setTimeout(() => {
        const el = document.getElementById(`menu-section-${slug}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 60);
    } else {
      setSelectedCategory(slug);
      setCurrentPage(1);
    }
  };

  const hasActiveFilters = Boolean(
    selectedCategory !== "all" ||
    dietFilter ||
    specialOnly ||
    bestsellerOnly ||
    searchText.trim() ||
    sortOption !== "category"
  );

  const activeCategoryName =
    categories.find((c) => c.slug === selectedCategory)?.name ?? "Healthy Menu";
  const areaSummary = buildLocalAreaSummary(settings.serviceAreas);

  return (
    <div className="min-h-screen bg-oat pb-28 md:pb-12">
      <SeoHead
        title={`${selectedCategory !== "all" ? `${activeCategoryName} — ` : ""}Menu | ${settings.cafeName} Pune`}
        description={`Browse freshly made ${selectedCategory !== "all" ? activeCategoryName.toLowerCase() : "zero-maida pizzas, avocado toast, salads, baked chips & smoothies"} delivered across ${areaSummary}.`}
        canonicalPath="/menu"
        keywords={`healthy menu Pune, ${activeCategoryName} Pune, order healthy food ${settings.serviceAreas.join(", ")}`}
        structuredData={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Menu", path: "/menu" },
        ])}
      />
      {/* Compact Swiggy-Style Kitchen Header Card */}
      <div className="border-b border-forest/10 bg-white py-5 sm:py-7">
        <Container size="xl">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-widest text-terracotta">
                  Home Cloud Kitchen
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    kitchenConfig?.isAcceptingOrders !== false
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      kitchenConfig?.isAcceptingOrders !== false ? "bg-emerald-600" : "bg-red-600"
                    }`}
                  />
                  {kitchenConfig?.isAcceptingOrders !== false ? "Accepting Orders" : "Closed"}
                </span>
              </div>
              <h1 className="mt-1 font-display text-2xl font-bold text-ink sm:text-4xl">
                {kitchenConfig?.cafeName ?? "Akshav Healthy Cafe"} Menu
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted sm:text-sm">
                <span className="inline-flex items-center gap-1 font-semibold text-forest">
                  <Clock className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                  {kitchenConfig?.estimatedDeliveryMins ?? "30–40 mins"}
                </span>
                <span>· {kitchenConfig?.operatingHours ?? "7:30 AM – 10:30 PM Daily"}</span>
                <span>· Zero Maida &amp; Freshly Made</span>
              </p>

              <div className="mt-3 max-w-xl">
                <BatchSlotBanner config={kitchenConfig} variant="inline" />
              </div>
            </div>

            {!loading && !error && (
              <div className="hidden items-center gap-2 md:flex">
                <span className="mr-2 text-xs font-semibold text-ink-muted">
                  {pagination.totalItems} {pagination.totalItems === 1 ? "dish" : "dishes"}
                </span>
                <div className="inline-flex rounded-xl border border-forest/15 bg-oat p-1">
                  <button
                    type="button"
                    onClick={() => setDesktopViewMode("GRID")}
                    aria-label="Grid view"
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      desktopViewMode === "GRID"
                        ? "bg-white text-forest shadow-sm"
                        : "text-ink-muted"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                    Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setDesktopViewMode("LIST")}
                    aria-label="Compact Swiggy list view"
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      desktopViewMode === "LIST"
                        ? "bg-white text-forest shadow-sm"
                        : "text-ink-muted"
                    }`}
                  >
                    <List className="h-3.5 w-3.5" aria-hidden="true" />
                    Menu List
                  </button>
                </div>
              </div>
            )}
          </div>
        </Container>
      </div>

      {/* Sticky Swiggy Search & Filter Chips Toolbar */}
      <div className="sticky top-16 z-30 border-b border-forest/10 bg-oat/95 py-3 shadow-sm backdrop-blur">
        <Container size="xl" className="space-y-2.5">
          {/* Search Input */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search for dishes"
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder='Search for "Avocado", "Pizza", "Shake"...'
                className="w-full rounded-xl border border-forest/15 bg-white py-2.5 pl-10 pr-9 text-sm text-ink placeholder:text-ink-muted focus:border-forest focus:outline-none"
              />
              {searchText && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchText("");
                    setCurrentPage(1);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <select
              aria-label="Sort menu dishes"
              value={sortOption}
              onChange={(e) => {
                setSortOption(e.target.value as ProductSortOption);
                setCurrentPage(1);
              }}
              className="hidden rounded-xl border border-forest/15 bg-white px-3 py-2.5 text-xs font-semibold text-ink focus:border-forest focus:outline-none sm:block"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Horizontal Scrollable Swiggy Quick-Filter Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {/* Pure Veg Toggle */}
            <button
              type="button"
              onClick={() => {
                setDietFilter((prev) => (prev === "VEG" ? "" : "VEG"));
                setCurrentPage(1);
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                dietFilter === "VEG"
                  ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                  : "border-forest/15 bg-white text-ink"
              }`}
            >
              <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm border border-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-700" />
              </span>
              Pure Veg
            </button>

            {/* Non-Veg Toggle */}
            <button
              type="button"
              onClick={() => {
                setDietFilter((prev) => (prev === "NON_VEG" ? "" : "NON_VEG"));
                setCurrentPage(1);
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                dietFilter === "NON_VEG"
                  ? "border-red-700 bg-red-50 text-red-900"
                  : "border-forest/15 bg-white text-ink"
              }`}
            >
              <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm border border-red-700">
                <span className="h-1.5 w-1.5 rounded-full bg-red-700" />
              </span>
              Non-Veg
            </button>

            {/* Bestseller Chip */}
            <button
              type="button"
              onClick={() => {
                setBestsellerOnly((prev) => !prev);
                setCurrentPage(1);
              }}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                bestsellerOnly
                  ? "border-terracotta bg-terracotta text-white"
                  : "border-forest/15 bg-white text-ink"
              }`}
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              Bestseller
            </button>

            {/* Specials Chip */}
            <button
              type="button"
              onClick={() => {
                setSpecialOnly((prev) => !prev);
                setCurrentPage(1);
              }}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                specialOnly
                  ? "border-amber-600 bg-amber-500 text-white"
                  : "border-forest/15 bg-white text-ink"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Today&apos;s Special
            </button>

            {/* Mobile inline sort selector */}
            <select
              aria-label="Mobile sort menu"
              value={sortOption}
              onChange={(e) => {
                setSortOption(e.target.value as ProductSortOption);
                setCurrentPage(1);
              }}
              className="shrink-0 rounded-full border border-forest/15 bg-white px-3 py-1.5 text-xs font-bold text-ink sm:hidden"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Sort: {opt.label}
                </option>
              ))}
            </select>

            {/* Category Jump Chips (Desktop + Mobile) */}
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryJump(cat.slug)}
                className={`hidden shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition md:inline-flex ${
                  selectedCategory === cat.slug
                    ? "border-forest bg-forest text-oat"
                    : "border-forest/15 bg-white text-ink-muted hover:text-forest"
                }`}
              >
                {cat.name}
              </button>
            ))}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-bold text-terracotta underline"
              >
                Clear All
              </button>
            )}
          </div>
        </Container>
      </div>

      {/* Main Content Area */}
      <Container size="xl" className="mt-4">
        {error && (
          <div className="mt-6">
            <ErrorState
              title="Could not load product catalogue"
              message={error}
              onRetry={loadProducts}
            />
          </div>
        )}

        {loading && !error && (
          <div className="mt-6 space-y-6">
            <div className="flex justify-center pt-2">
              <BrandLoader compact label="Loading fresh dishes &amp; categories..." />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <SkeletonCard key={n} />
              ))}
            </div>
          </div>
        )}

        {!loading && !error && products.length === 0 && (
          <div className="mt-10">
            <EmptyState
              icon={<SlidersHorizontal className="h-6 w-6" aria-hidden="true" />}
              title="No matching dishes found"
              description="Try clearing your search or switching Pure Veg, Bestsellers, and category filters."
              action={
                <Button variant="primary" size="sm" onClick={resetFilters}>
                  Reset Filters
                </Button>
              }
            />
          </div>
        )}

        {!loading && !error && products.length > 0 && (
          <>
            {shouldGroupByCategory ? (
              <div className="space-y-3 md:space-y-8">
                {groupedSections.map((group) => {
                  const isCollapsed = Boolean(collapsedCategories[group.id]);
                  return (
                    <section
                      key={group.id}
                      id={`menu-section-${group.slug}`}
                      aria-labelledby={`cat-heading-${group.slug}`}
                      className="scroll-mt-44 overflow-hidden rounded-2xl border border-forest/10 bg-white px-4 py-3 shadow-sm sm:px-6 sm:py-5"
                    >
                      {/* Collapsible Category Accordion Header */}
                      <button
                        type="button"
                        aria-expanded={!isCollapsed}
                        onClick={() => toggleSection(group.id)}
                        className="flex w-full items-center justify-between gap-3 py-1 text-left"
                      >
                        <div>
                          <h2
                            id={`cat-heading-${group.slug}`}
                            className="font-display text-lg font-extrabold text-ink sm:text-2xl"
                          >
                            {group.name} ({group.items.length})
                          </h2>
                          {group.description && !isCollapsed && (
                            <p className="mt-0.5 text-xs text-ink-muted">{group.description}</p>
                          )}
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-oat text-forest">
                          {isCollapsed ? (
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronUp className="h-4 w-4" aria-hidden="true" />
                          )}
                        </span>
                      </button>

                      {!isCollapsed && (
                        <>
                          {/* Mobile Swiggy Horizontal List View (Always active on < md) */}
                          <div className="mt-2 md:hidden">
                            {group.items.map((product) => (
                              <SwiggyMenuItemRow key={product.id} product={product} />
                            ))}
                          </div>

                          {/* Desktop View (Grid or Swiggy Menu List toggleable) */}
                          <div className="mt-5 hidden md:block">
                            {desktopViewMode === "LIST" ? (
                              <div className="divide-y divide-forest/10">
                                {group.items.map((product) => (
                                  <SwiggyMenuItemRow key={product.id} product={product} />
                                ))}
                              </div>
                            ) : (
                              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                                {group.items.map((product) => (
                                  <ProductCard key={product.id} product={product} />
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-forest/10 bg-white px-4 py-3 shadow-sm sm:p-6">
                {selectedCategory !== "all" && (
                  <div className="mb-3 flex items-center justify-between border-b border-forest/10 pb-3">
                    <h2 className="font-display text-xl font-bold text-ink">
                      {categories.find((c) => c.slug === selectedCategory)?.name ??
                        "Filtered Dishes"}{" "}
                      ({products.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSelectedCategory("all")}
                      className="text-xs font-bold text-forest underline"
                    >
                      Show All Stations
                    </button>
                  </div>
                )}

                <div className="md:hidden">
                  {products.map((product) => (
                    <SwiggyMenuItemRow key={product.id} product={product} />
                  ))}
                </div>

                <div className="hidden md:block">
                  {desktopViewMode === "LIST" ? (
                    <div>
                      {products.map((product) => (
                        <SwiggyMenuItemRow key={product.id} product={product} />
                      ))}
                    </div>
                  ) : (
                    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                      {products.map((product) => (
                        <ProductCard key={product.id} product={product} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {pagination.totalPages > 1 && (
              <div className="mt-8 border-t border-forest/10 pt-6">
                <Pagination
                  currentPage={pagination.page}
                  totalPages={pagination.totalPages}
                  totalItems={pagination.totalItems}
                  pageSize={pagination.limit}
                  onPageChange={(page) => {
                    setCurrentPage(page);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                />
              </div>
            )}
          </>
        )}
      </Container>

      {/* Mobile Floating Swiggy "MENU" Category Jump Button */}
      {categories.length > 0 && (
        <button
          type="button"
          onClick={() => setMenuDrawerOpen(true)}
          aria-label="Open menu categories"
          className={`fixed right-4 z-40 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-3 text-xs font-extrabold tracking-widest text-oat shadow-xl transition hover:bg-forest md:hidden ${
            cart.totalQuantity > 0 ? "bottom-[142px]" : "bottom-20"
          }`}
        >
          <UtensilsCrossed className="h-4 w-4 text-terracotta-light" aria-hidden="true" />
          MENU
        </button>
      )}

      {/* Mobile Sticky Swiggy Bottom Cart Summary Bar */}
      {cart.totalQuantity > 0 && (
        <div className="fixed bottom-[72px] left-3 right-3 z-40 md:hidden">
          <Link
            to="/cart"
            className="flex items-center justify-between rounded-2xl bg-forest px-4 py-3 text-oat shadow-2xl transition active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
                <ShoppingBag className="h-4 w-4 text-white" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-extrabold text-white">
                  {cart.totalQuantity} {cart.totalQuantity === 1 ? "item" : "items"} · ₹
                  {cart.subtotal}
                </p>
                {cart.totalSavings > 0 ? (
                  <p className="text-[11px] font-medium text-emerald-200">
                    Saving ₹{cart.totalSavings} on this order
                  </p>
                ) : (
                  <p className="text-[11px] text-oat/80">Extra charges may apply at checkout</p>
                )}
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-forest">
              View Cart
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </Link>
        </div>
      )}

      {/* Swiggy-Style Category Jump Sheet Modal */}
      <Modal
        open={menuDrawerOpen}
        onClose={() => setMenuDrawerOpen(false)}
        title="Jump to Kitchen Station"
      >
        <div className="divide-y divide-forest/10">
          <button
            type="button"
            onClick={() => {
              setMenuDrawerOpen(false);
              setSelectedCategory("all");
              setCurrentPage(1);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="flex w-full items-center justify-between py-3 text-left text-sm font-bold text-ink hover:text-forest"
          >
            <span>All Dishes</span>
            <span className="rounded-full bg-oat px-2.5 py-0.5 text-xs font-bold text-forest">
              {pagination.totalItems}
            </span>
          </button>

          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleCategoryJump(cat.slug)}
              className="flex w-full items-center justify-between py-3 text-left text-sm font-semibold text-ink hover:text-forest"
            >
              <span>{cat.name}</span>
              <span className="rounded-full bg-oat px-2.5 py-0.5 text-xs font-bold text-forest">
                {cat.productCount}
              </span>
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}
