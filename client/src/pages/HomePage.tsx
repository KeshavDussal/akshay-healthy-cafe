import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ProductCard from "../components/ProductCard";
import ProductDetailModal from "../components/ProductDetailModal";
import { fetchHome } from "../lib/api";
import type { HomePayload, Product } from "../types/storefront";

export default function HomePage() {
  const [data, setData] = useState<HomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [copiedCode, setCopiedCode] = useState<string>("");

  const loadHome = () => {
    setLoading(true);
    setError(null);
    fetchHome()
      .then((res) => setData(res))
      .catch((err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : "Could not reach the Akshav Healthy Cafe API."
        );
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadHome();
  }, []);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(""), 2000);
    } catch {
      setCopiedCode(code);
    }
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-forest text-oat">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-oat/20 bg-white/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-oat">
              <Sparkles className="h-3.5 w-3.5 text-terracotta" />
              Small-Batch Home Cloud Kitchen
            </span>

            <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Honest, wholesome food crafted fresh every morning.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-oat/80 sm:text-lg">
              Zero maida, zero refined sugar, and zero shortcuts. From smashed avocado sourdough
              and millet-crust pizzas to A2 ghee-roasted makhana—prepared in our home kitchen and
              delivered warm to your door.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/menu"
                className="inline-flex items-center gap-2 rounded-xl bg-terracotta px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:bg-terracotta-dark"
              >
                Order Now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/menu?special=true"
                className="inline-flex items-center gap-2 rounded-xl border border-oat/25 bg-white/5 px-5 py-3.5 text-sm font-semibold text-oat transition hover:bg-white/15"
              >
                Today&apos;s Specials
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-6 border-t border-oat/15 pt-6 text-xs text-oat/80 sm:text-sm">
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-terracotta" />
                100% Cold-Pressed Oils &amp; A2 Ghee
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock className="h-4 w-4 text-terracotta" />
                {data?.deliveryConfig?.estimatedDeliveryMins ?? "30–40 mins"} Fresh Delivery
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-oat/15 shadow-2xl">
              <img
                src="/images/hero-cafe.jpg"
                alt="Freshly smashed avocado toast prepared at Akshav Healthy Cafe"
                className="h-full w-full object-cover"
              />
              <div className="absolute bottom-4 left-4 right-4 rounded-xl bg-oat/95 p-4 text-ink shadow-lg backdrop-blur sm:max-w-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-terracotta">
                  Morning Kitchen Highlight
                </span>
                <p className="mt-0.5 font-display text-lg font-semibold">
                  Smashed Avocado Multigrain Toast
                </p>
                <p className="text-xs text-ink-muted">Starting at ₹219 · 2 pieces</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Delivery Availability Banner */}
      <section
        id="delivery"
        className="border-b border-forest/10 bg-oat-warm/80 py-4"
        aria-label="Delivery availability information"
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs sm:px-6 sm:text-sm lg:px-8">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-semibold text-forest">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              {data?.deliveryConfig?.isAcceptingOrders === false
                ? "Kitchen Closed"
                : "Accepting Orders Now"}
            </span>
            <span className="inline-flex items-center gap-1.5 text-ink-muted">
              <MapPin className="h-4 w-4 text-terracotta" />
              Delivering across{" "}
              <strong className="text-ink">
                {data?.deliveryConfig?.serviceAreas.join(", ") ??
                  "Indiranagar, Koramangala, HSR Layout, Jayanagar"}
              </strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-forest" />
              Free delivery over ₹{data?.deliveryConfig?.freeDeliveryThreshold ?? 499}
            </span>
            <span>
              Min order:{" "}
              <strong className="text-ink">
                ₹{data?.deliveryConfig?.minOrderAmount ?? 199}
              </strong>
            </span>
            <span>{data?.deliveryConfig?.operatingHours ?? "7:30 AM – 10:30 PM Daily"}</span>
          </div>
        </div>
      </section>

      {/* API / Database Connection Helper Banner if backend isn't reachable */}
      {error && (
        <div className="mx-auto mt-8 max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-semibold">
                  Backend API / PostgreSQL not connected yet ({error})
                </h2>
                <p className="mt-1 text-xs text-amber-900">
                  Start PostgreSQL (<code>docker compose up -d</code>), push &amp; seed the schema
                  (<code>npm run db:push &amp;&amp; npm run db:seed</code>), and start the
                  Express server (<code>npm run dev:server</code>).
                </p>
              </div>
              <button
                type="button"
                onClick={loadHome}
                className="rounded-lg bg-amber-900 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800"
              >
                Retry Connection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-80 animate-pulse rounded-2xl border border-forest/10 bg-white/70"
              />
            ))}
          </div>
        </div>
      )}

      {data && (
        <>
          {/* Offers & Discounts */}
          {data.offers.length > 0 && (
            <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
              <div className="grid gap-4 md:grid-cols-3">
                {data.offers.map((offer) => {
                  const isCopied = copiedCode === offer.code;
                  return (
                    <div
                      key={offer.id}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-terracotta/25 bg-white p-4 shadow-sm"
                    >
                      <div>
                        <span className="inline-block rounded-md bg-terracotta/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-terracotta">
                          {offer.discountLabel}
                        </span>
                        <h3 className="mt-1.5 text-sm font-bold text-ink">{offer.title}</h3>
                        <p className="mt-0.5 text-xs text-ink-muted">{offer.subtitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(offer.code)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-forest/40 bg-oat px-3 py-2 text-xs font-bold text-forest transition hover:bg-forest hover:text-oat"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            {offer.code}
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Food Categories */}
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-terracotta">
                  Browse by Category
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold text-ink">
                  Crafted across four kitchen stations
                </h2>
              </div>
              <Link
                to="/menu"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:text-terracotta"
              >
                View Full Menu
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {data.categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/menu?category=${cat.slug}`}
                  className="group overflow-hidden rounded-2xl border border-forest/10 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="aspect-[16/10] overflow-hidden bg-oat-warm">
                    {cat.imageUrl && (
                      <img
                        src={cat.imageUrl}
                        alt={cat.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    )}
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-lg font-semibold text-ink group-hover:text-forest">
                        {cat.name}
                      </h3>
                      <span className="rounded-full bg-oat-warm px-2.5 py-0.5 text-xs font-semibold text-forest">
                        {cat.productCount} items
                      </span>
                    </div>
                    {cat.description && (
                      <p className="mt-1.5 line-clamp-2 text-xs text-ink-muted">
                        {cat.description}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Today's Special Products */}
          <section className="bg-oat-warm/60 py-14">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-terracotta">
                    Chef&apos;s Daily Highlights
                  </p>
                  <h2 className="mt-1 font-display text-3xl font-semibold text-ink">
                    Today&apos;s Specials
                  </h2>
                </div>
                <Link
                  to="/menu?special=true"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:text-terracotta"
                >
                  See all specials <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data.todaysSpecials.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onSelect={setSelectedProduct}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* Bestselling Products */}
          <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-terracotta">
                  Customer Favorites
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold text-ink">
                  Bestselling Nourishment
                </h2>
              </div>
              <Link
                to="/menu"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:text-terracotta"
              >
                Explore all dishes <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {data.bestsellers.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onSelect={setSelectedProduct}
                />
              ))}
            </div>
          </section>

          {/* Customer Reviews */}
          <section className="border-t border-forest/10 bg-white py-14">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-terracotta">
                  Neighborhood Voices
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold text-ink">
                  Loved by regular home-kitchen patrons
                </h2>
              </div>

              <div className="mt-8 grid gap-6 md:grid-cols-3">
                {data.reviews.map((review) => (
                  <article
                    key={review.id}
                    className="flex flex-col justify-between rounded-2xl border border-forest/10 bg-oat p-6"
                  >
                    <div>
                      <div className="flex gap-1 text-terracotta" aria-label={`${review.rating} stars`}>
                        {Array.from({ length: review.rating }).map((_, idx) => (
                          <Star key={idx} className="h-4 w-4 fill-current" />
                        ))}
                      </div>
                      <p className="mt-3 text-sm leading-relaxed text-ink">
                        &ldquo;{review.comment}&rdquo;
                      </p>
                    </div>
                    <div className="mt-5 border-t border-forest/10 pt-3 text-xs">
                      <strong className="block text-ink">{review.customerName}</strong>
                      <span className="text-ink-muted">
                        {review.location} · Ordered {review.productOrdered}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />
    </div>
  );
}
