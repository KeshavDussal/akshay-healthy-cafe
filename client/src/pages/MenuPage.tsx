import { Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import ProductCard from "../components/ProductCard";
import ProductDetailModal from "../components/ProductDetailModal";
import {
  Button,
  Container,
  EmptyState,
  ErrorState,
  Pagination,
  Select,
  SkeletonCard,
} from "../components/ui";
import { fetchCategories, fetchProductBySlug, fetchProducts } from "../lib/api";
import type {
  CategorySummary,
  DietType,
  PaginatedProductsResponse,
  Product,
  ProductSortOption,
} from "../types/storefront";

const PAGE_SIZE = 6;

const SORT_OPTIONS: { value: ProductSortOption; label: string }[] = [
  { value: "category", label: "Grouped by Category" },
  { value: "popular", label: "Most Popular" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
];

export default function MenuPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState<PaginatedProductsResponse["pagination"]>({
    page: 1,
    limit: PAGE_SIZE,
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
  const [sortOption, setSortOption] = useState<ProductSortOption>(
    (searchParams.get("sort") as ProductSortOption) ?? "category"
  );
  const [searchText, setSearchText] = useState<string>(searchParams.get("search") ?? "");
  const [currentPage, setCurrentPage] = useState<number>(
    Math.max(1, Number(searchParams.get("page") ?? "1") || 1)
  );
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch(() => {
        // handled cleanly by main catalogue fetch
      });
  }, []);

  useEffect(() => {
    if (slug) {
      fetchProductBySlug(slug)
        .then(setSelectedProduct)
        .catch(() => {});
    }
  }, [slug]);

  const loadProducts = useCallback(() => {
    setLoading(true);
    setError(null);

    return fetchProducts({
      category: selectedCategory,
      diet: dietFilter,
      search: searchText,
      special: specialOnly,
      sort: sortOption,
      page: currentPage,
      limit: PAGE_SIZE,
    })
      .then((res) => {
        setProducts(res.items);
        setPagination(res.pagination);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load menu.");
      })
      .finally(() => setLoading(false));
  }, [selectedCategory, dietFilter, searchText, specialOnly, sortOption, currentPage]);

  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (selectedCategory !== "all") nextParams.set("category", selectedCategory);
    if (dietFilter) nextParams.set("diet", dietFilter);
    if (specialOnly) nextParams.set("special", "true");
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
    setSortOption("category");
    setSearchText("");
    setCurrentPage(1);
  };

  // Group products under their respective category headings when browsing all categories in category order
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

  return (
    <div className="py-10">
      <Container size="xl">
        <div className="flex flex-col justify-between gap-4 border-b border-forest/10 pb-8 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-terracotta">
              Akshav Healthy Cafe Catalogue
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-ink sm:text-4xl">
              Fresh Home-Kitchen Menu
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-ink-muted">
              Showing active and currently available dishes crafted fresh with zero maida and zero
              refined sugar.
            </p>
          </div>
          {!loading && !error && (
            <p className="text-xs font-semibold text-ink-muted">
              {pagination.totalItems} {pagination.totalItems === 1 ? "dish" : "dishes"} available
            </p>
          )}
        </div>

        {/* Filters & Sorting Toolbar */}
        <div className="mt-6 space-y-4 rounded-2xl border border-forest/10 bg-white p-4 shadow-sm">
          {/* Category Pills */}
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Food categories">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("all");
                setCurrentPage(1);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                selectedCategory === "all"
                  ? "bg-forest text-oat"
                  : "bg-oat text-ink-muted hover:text-forest"
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.slug);
                  setCurrentPage(1);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === cat.slug
                    ? "bg-forest text-oat"
                    : "bg-oat text-ink-muted hover:text-forest"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Search + Diet + Specials + Sort */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
            <div className="relative lg:col-span-5">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search dishes or ingredients"
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search dishes, ingredients..."
                className="w-full rounded-xl border border-forest/15 bg-oat py-2.5 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-forest focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:col-span-4">
              <div className="inline-flex items-center rounded-xl border border-forest/15 bg-oat p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setDietFilter("");
                    setCurrentPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1 ${
                    dietFilter === "" ? "bg-white text-forest shadow-sm" : "text-ink-muted"
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDietFilter("VEG");
                    setCurrentPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1 ${
                    dietFilter === "VEG" ? "bg-white text-emerald-800 shadow-sm" : "text-ink-muted"
                  }`}
                >
                  Veg
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDietFilter("NON_VEG");
                    setCurrentPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1 ${
                    dietFilter === "NON_VEG" ? "bg-white text-red-800 shadow-sm" : "text-ink-muted"
                  }`}
                >
                  Non-Veg
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSpecialOnly((prev) => !prev);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  specialOnly
                    ? "border-terracotta bg-terracotta text-white"
                    : "border-forest/15 bg-oat text-ink-muted hover:text-ink"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Specials
              </button>
            </div>

            <div className="lg:col-span-3">
              <Select
                aria-label="Sort products"
                value={sortOption}
                onChange={(e) => {
                  setSortOption(e.target.value as ProductSortOption);
                  setCurrentPage(1);
                }}
                options={SORT_OPTIONS}
              />
            </div>
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="mt-8">
            <ErrorState
              title="Could not load product catalogue"
              message={error}
              onRetry={loadProducts}
            />
          </div>
        )}

        {/* Loading State */}
        {loading && !error && (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <SkeletonCard key={n} />
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && products.length === 0 && (
          <div className="mt-10">
            <EmptyState
              icon={<SlidersHorizontal className="h-6 w-6" aria-hidden="true" />}
              title="No matching dishes found"
              description="Try clearing your search or switching food categories and dietary filters."
              action={
                <Button variant="primary" size="sm" onClick={resetFilters}>
                  Reset Filters
                </Button>
              }
            />
          </div>
        )}

        {/* Product Results: Grouped by Category or Sorted Grid */}
        {!loading && !error && products.length > 0 && (
          <>
            {shouldGroupByCategory ? (
              <div className="mt-10 space-y-12">
                {groupedSections.map((group) => (
                  <section key={group.id} aria-labelledby={`cat-heading-${group.slug}`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-forest/10 pb-3">
                      <div>
                        <h2
                          id={`cat-heading-${group.slug}`}
                          className="font-display text-2xl font-semibold text-ink"
                        >
                          {group.name}
                        </h2>
                        {group.description && (
                          <p className="mt-1 text-xs text-ink-muted">{group.description}</p>
                        )}
                      </div>
                      <span className="rounded-full bg-oat-warm px-3 py-1 text-xs font-semibold text-forest">
                        {group.items.length} {group.items.length === 1 ? "item" : "items"}
                      </span>
                    </div>

                    <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                      {group.items.map((product) => (
                        <ProductCard
                          key={product.id}
                          product={product}
                          onSelect={setSelectedProduct}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} onSelect={setSelectedProduct} />
                ))}
              </div>
            )}

            <div className="mt-10 border-t border-forest/10 pt-6">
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
          </>
        )}
      </Container>

      <ProductDetailModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
    </div>
  );
}
