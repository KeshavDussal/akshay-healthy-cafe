import { Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import ProductCard from "../components/ProductCard";
import ProductDetailModal from "../components/ProductDetailModal";
import { fetchCategories, fetchProductBySlug, fetchProducts } from "../lib/api";
import type { CategorySummary, DietType, Product } from "../types/storefront";

export default function MenuPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>(
    searchParams.get("category") ?? "all"
  );
  const [dietFilter, setDietFilter] = useState<DietType | "">(
    (searchParams.get("diet") as DietType) ?? ""
  );
  const [specialOnly, setSpecialOnly] = useState<boolean>(
    searchParams.get("special") === "true"
  );
  const [searchText, setSearchText] = useState<string>(searchParams.get("search") ?? "");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch(() => {
        // handled via main products fetch
      });
  }, []);

  useEffect(() => {
    if (slug) {
      fetchProductBySlug(slug)
        .then(setSelectedProduct)
        .catch(() => {});
    }
  }, [slug]);

  useEffect(() => {
    const nextParams = new URLSearchParams();
    if (selectedCategory !== "all") nextParams.set("category", selectedCategory);
    if (dietFilter) nextParams.set("diet", dietFilter);
    if (specialOnly) nextParams.set("special", "true");
    if (searchText.trim()) nextParams.set("search", searchText.trim());
    setSearchParams(nextParams, { replace: true });

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchProducts({
      category: selectedCategory,
      diet: dietFilter,
      search: searchText,
      special: specialOnly,
    })
      .then((res) => {
        if (!cancelled) setProducts(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load menu.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCategory, dietFilter, specialOnly, searchText, setSearchParams]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="border-b border-forest/10 pb-8">
        <p className="text-xs font-bold uppercase tracking-widest text-terracotta">
          Akshav Healthy Cafe Catalogue
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink sm:text-4xl">
          Fresh Home-Kitchen Menu
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">
          Explore clean breakfasts, whole-grain pizzas, protein shakes, and A2 ghee-roasted snacks.
          Click any item to view full ingredients, nutrition, pack sizes, and add-ons.
        </p>
      </div>

      {/* Filters Toolbar */}
      <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-forest/10 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        {/* Category Pills */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Food categories">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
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
              onClick={() => setSelectedCategory(cat.slug)}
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

        {/* Search + Diet + Specials */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search dishes, ingredients..."
              className="w-full rounded-xl border border-forest/15 bg-oat py-2 pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-forest focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center rounded-xl border border-forest/15 bg-oat p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setDietFilter("")}
              className={`rounded-lg px-2.5 py-1 ${
                dietFilter === "" ? "bg-white text-forest shadow-sm" : "text-ink-muted"
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setDietFilter("VEG")}
              className={`rounded-lg px-2.5 py-1 ${
                dietFilter === "VEG" ? "bg-white text-emerald-800 shadow-sm" : "text-ink-muted"
              }`}
            >
              Veg
            </button>
            <button
              type="button"
              onClick={() => setDietFilter("NON_VEG")}
              className={`rounded-lg px-2.5 py-1 ${
                dietFilter === "NON_VEG" ? "bg-white text-red-800 shadow-sm" : "text-ink-muted"
              }`}
            >
              Non-Veg
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSpecialOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              specialOnly
                ? "border-terracotta bg-terracotta text-white"
                : "border-forest/15 bg-oat text-ink-muted hover:text-ink"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Specials
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          {error} — make sure PostgreSQL and the Express server (<code>npm run dev:server</code>)
          are running.
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-80 animate-pulse rounded-2xl border border-forest/10 bg-white/70"
            />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-forest/10 bg-white p-10 text-center">
          <SlidersHorizontal className="mx-auto h-8 w-8 text-ink-muted" />
          <h2 className="mt-3 font-display text-xl font-semibold text-ink">
            No matching dishes found
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Try clearing your search or switching food categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory("all");
              setDietFilter("");
              setSpecialOnly(false);
              setSearchText("");
            }}
            className="mt-4 rounded-lg bg-forest px-4 py-2 text-xs font-semibold text-oat"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onSelect={setSelectedProduct}
            />
          ))}
        </div>
      )}

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />
    </div>
  );
}
