import { ArrowRight, LayoutGrid } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SeoHead from "../components/SeoHead";
import { Container, EmptyState, ErrorState, SkeletonCard } from "../components/ui";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import { fetchPublicCategories } from "../lib/categoryApi";
import { buildBreadcrumbSchema, buildLocalAreaSummary } from "../lib/seo";
import type { CategorySummary } from "../types/storefront";

export default function CategoriesPage() {
  const { settings } = useWebsiteSettings();
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = () => {
    setLoading(true);
    setError(null);
    fetchPublicCategories()
      .then(setCategories)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load categories.");
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCategories();
  }, []);

  return (
    <div className="py-12">
      <SeoHead
        title={`Food Categories | ${settings.cafeName} Pune`}
        description={`Explore healthy breakfast, stone-baked millet pizzas, fruit salads, garden salads, baked chips & protein smoothies across ${buildLocalAreaSummary(settings.serviceAreas)}.`}
        canonicalPath="/categories"
        structuredData={buildBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Categories", path: "/categories" },
        ])}
      />
      <Container size="xl">
        <div className="border-b border-forest/10 pb-8">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-terracotta">
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Akshav Kitchen Stations
          </span>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
            Browse by Food Category
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">
            Every station in our home cloud kitchen focuses on clean, minimally processed
            ingredients—zero maida, zero refined sugar, and cold-pressed oils.
          </p>
        </div>

        {error && (
          <div className="mt-8">
            <ErrorState
              title="Could not load categories"
              message={error}
              onRetry={loadCategories}
            />
          </div>
        )}

        {loading && (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <SkeletonCard key={n} />
            ))}
          </div>
        )}

        {!loading && !error && categories.length === 0 && (
          <div className="mt-8">
            <EmptyState
              title="No active categories right now"
              description="Check back soon as we update today's fresh kitchen menu."
            />
          </div>
        )}

        {!loading && !error && categories.length > 0 && (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/menu?category=${cat.slug}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-forest/10 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-oat-warm">
                  {cat.imageUrl ? (
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs font-medium text-ink-muted">
                      No image
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-semibold text-ink group-hover:text-forest">
                      {cat.name}
                    </h2>
                    <span className="rounded-full bg-oat-warm px-2.5 py-0.5 text-xs font-semibold text-forest">
                      {cat.productCount} {cat.productCount === 1 ? "dish" : "dishes"}
                    </span>
                  </div>

                  {cat.description && (
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-muted">
                      {cat.description}
                    </p>
                  )}

                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-terracotta group-hover:text-forest">
                    Explore {cat.name}
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Container>
    </div>
  );
}
