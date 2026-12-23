import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Droplets,
  Leaf,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Sprout,
  Star,
  Truck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import BatchSlotBanner from "../components/BatchSlotBanner";
import ProductCard from "../components/ProductCard";
import SeoHead from "../components/SeoHead";
import { BrandLoader, Button, Container, ErrorState, SkeletonCard } from "../components/ui";
import { useToast } from "../hooks/useToast";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import { fetchHome } from "../lib/api";
import { buildLocalAreaSummary, buildLocalRestaurantSchema, buildWebSiteSchema } from "../lib/seo";
import type { HomePayload } from "../types/storefront";

export default function HomePage() {
  const { toast } = useToast();
  const { settings: siteSettings } = useWebsiteSettings();

  const [data, setData] = useState<HomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string>("");
  const [selectedArea, setSelectedArea] = useState<string>("Kothrud");

  const loadHome = () => {
    setLoading(true);
    setError(null);
    fetchHome()
      .then((res) => {
        setData(res);
        if (res.deliveryConfig?.serviceAreas.length) {
          setSelectedArea(res.deliveryConfig.serviceAreas[0]);
        }
      })
      .catch((err: unknown) => {
        setError(
          err instanceof Error ? err.message : "Could not reach the Akshav Healthy Cafe API."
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
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
    setCopiedCode(code);
    toast.success(`Coupon code ${code} copied to clipboard.`, "Offer Ready");
    window.setTimeout(() => setCopiedCode(""), 2200);
  };

  const serviceAreas = data?.deliveryConfig?.serviceAreas ?? [
    "Kothrud",
    "Baner",
    "Wakad",
    "Viman Nagar",
    "Koregaon Park",
  ];

  const avocadoProduct =
    data?.todaysSpecials.find(
      (p) => p.slug === "avocado-toast" || p.name.toLowerCase().includes("avocado")
    ) ??
    data?.bestsellers.find(
      (p) => p.slug === "avocado-toast" || p.name.toLowerCase().includes("avocado")
    ) ??
    null;
  const heroImageUrl =
    avocadoProduct?.imageUrl &&
    !avocadoProduct.imageUrl.includes("hero-cafe.jpg") &&
    !avocadoProduct.imageUrl.endsWith("/avocado-toast.jpg")
      ? avocadoProduct.imageUrl
      : "/images/hero-avocado-toast.jpg";
  const heroDefaultVariant =
    avocadoProduct?.variants.find((v) => v.isDefault && v.isAvailable) ??
    avocadoProduct?.variants[0] ??
    null;
  const heroPrice =
    heroDefaultVariant?.discountedPrice ??
    heroDefaultVariant?.price ??
    avocadoProduct?.discountedPrice ??
    avocadoProduct?.basePrice ??
    219;

  const areaSummary = buildLocalAreaSummary(serviceAreas);

  return (
    <div>
      <SeoHead
        title={`${siteSettings.cafeName} — Healthy Cloud Kitchen in Pune | Fresh Meals & Smoothies`}
        description={`Order freshly prepared zero-maida pizzas, smashed avocado toast, salads, baked chips & dryfruit smoothies in ${areaSummary}. Hygienic home cloud kitchen by ${siteSettings.cafeName}.`}
        canonicalPath="/"
        ogType="restaurant"
        image={heroImageUrl}
        keywords={`healthy cafe Pune, healthy food delivery ${serviceAreas.join(", ")}, home cloud kitchen Pune, avocado toast Pune, zero maida pizza Pune, fruit salad Pune`}
        structuredData={[
          buildLocalRestaurantSchema({
            ...siteSettings,
            serviceAreas,
          }),
          buildWebSiteSchema(siteSettings),
        ]}
      />
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-forest text-oat">
        {/* Subtle organic botanical glow & watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(200,109,59,0.16),transparent_48%),radial-gradient(circle_at_bottom_left,rgba(250,247,242,0.08),transparent_45%)]"
        />
        <Leaf
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-64 w-64 rotate-12 text-oat/[0.04]"
        />

        <Container
          size="xl"
          className="relative grid items-center gap-10 py-14 lg:grid-cols-12 lg:py-20"
        >
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-oat/20 bg-white/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-oat">
              <Sparkles className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
              {siteSettings.heroBadgeText}
            </span>

            <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              {siteSettings.heroHeadline}
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-oat/80 sm:text-lg">
              {siteSettings.heroSubheadline}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/menu"
                className="inline-flex items-center gap-2 rounded-xl bg-terracotta px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:bg-terracotta-dark"
              >
                Order Now
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/menu?special=true"
                className="inline-flex items-center gap-2 rounded-xl border border-oat/25 bg-white/5 px-5 py-3.5 text-sm font-semibold text-oat transition hover:bg-white/15"
              >
                Today&apos;s Specials
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 border-t border-oat/15 pt-6 text-xs text-oat/85 sm:text-sm">
              <span className="inline-flex items-center gap-2">
                <Leaf className="h-4 w-4 text-terracotta" aria-hidden="true" />
                Zero Maida &amp; Refined Sugar
              </span>
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-terracotta" aria-hidden="true" />
                Cold-Pressed Oils &amp; A2 Ghee
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock className="h-4 w-4 text-terracotta" aria-hidden="true" />
                {data?.deliveryConfig?.estimatedDeliveryMins ?? "30–40 mins"} Fresh Delivery
              </span>
              <span className="inline-flex items-center gap-2">
                <Star className="h-4 w-4 fill-terracotta text-terracotta" aria-hidden="true" />
                4.9 Rated Home Kitchen
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <Link
              to={avocadoProduct ? `/products/${avocadoProduct.slug}` : "/menu"}
              className="group relative block aspect-[4/3] overflow-hidden rounded-2xl border border-oat/15 shadow-2xl"
            >
              <img
                src={heroImageUrl}
                alt={
                  avocadoProduct?.name ??
                  "Freshly smashed avocado toast prepared at Akshav Healthy Cafe"
                }
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-forest/15 bg-oat/95 px-3 py-1 text-[11px] font-bold text-forest shadow-md backdrop-blur">
                <Sprout className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
                Fresh Morning Batch · Hygienic
              </span>
              <div className="absolute bottom-4 left-4 right-4 rounded-xl bg-oat/95 p-4 text-ink shadow-lg backdrop-blur sm:max-w-xs">
                <span className="text-[11px] font-bold uppercase tracking-wider text-terracotta">
                  Signature Special Recipe
                </span>
                <p className="mt-0.5 font-display text-lg font-semibold">
                  {avocadoProduct?.name ?? "Smashed Avocado Multigrain Toast"}
                </p>
                <p className="text-xs text-ink-muted">
                  Starting at ₹{heroPrice} · {heroDefaultVariant?.label ?? "2 pieces"}
                </p>
              </div>
            </Link>
          </div>
        </Container>
      </section>

      {/* Delivery Availability Section */}
      <section
        id="delivery"
        className="border-b border-forest/10 bg-oat-warm/80 py-5"
        aria-label="Delivery availability information"
      >
        <Container size="xl">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold text-forest shadow-sm">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    data?.deliveryConfig?.isAcceptingOrders === false
                      ? "bg-red-600"
                      : "bg-emerald-600"
                  }`}
                />
                {data?.deliveryConfig?.isAcceptingOrders === false
                  ? "Kitchen Closed"
                  : "Accepting Orders Now"}
              </span>
              <span className="inline-flex items-center gap-1.5 text-ink-muted">
                <MapPin className="h-4 w-4 text-terracotta" aria-hidden="true" />
                <span>Select delivery area:</span>
              </span>

              <select
                aria-label="Select delivery neighborhood"
                value={selectedArea}
                onChange={(e) => setSelectedArea(e.target.value)}
                className="rounded-lg border border-forest/20 bg-white px-2.5 py-1 text-xs font-semibold text-forest focus:border-forest focus:outline-none"
              >
                {serviceAreas.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>

              <span className="font-medium text-emerald-800">
                Available ({data?.deliveryConfig?.estimatedDeliveryMins ?? "30–40 mins"} ETA)
              </span>

              <BatchSlotBanner config={data?.deliveryConfig} variant="pill" />
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-muted sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-forest" aria-hidden="true" />
                {data?.deliveryConfig?.isDeliveryEnabled === false
                  ? "Delivery paused"
                  : `₹${data?.deliveryConfig?.deliveryFee ?? 35} delivery · Free over ₹${data?.deliveryConfig?.freeDeliveryThreshold ?? 499}`}
              </span>
              {data?.deliveryConfig?.isPickupEnabled && (
                <span className="font-medium text-forest">Self-Pickup Available</span>
              )}
              <span>
                Min order:{" "}
                <strong className="text-ink">₹{data?.deliveryConfig?.minOrderAmount ?? 199}</strong>
              </span>
              <span>{data?.deliveryConfig?.operatingHours ?? "7:30 AM – 10:30 PM Daily"}</span>
              {data?.deliveryConfig?.isAcceptingOrders === false &&
                data.deliveryConfig.closureReason && (
                  <span className="font-semibold text-red-700">
                    ({data.deliveryConfig.closureReason})
                  </span>
                )}
            </div>
          </div>
        </Container>
      </section>

      {/* API / Database Error Banner */}
      {error && (
        <Container size="xl" className="mt-8">
          <ErrorState
            variant="inline"
            title="Could not load live kitchen menu"
            message={`${error} Ensure PostgreSQL (docker compose up -d), Prisma migrations (npm run db:migrate:deploy), seed (npm run db:seed), and the Express server (npm run dev:server) are running.`}
            onRetry={loadHome}
            retryLabel="Retry"
          />
        </Container>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <Container size="xl" className="py-14">
          <div className="mb-8 flex justify-center">
            <BrandLoader compact label="Preparing today's fresh kitchen menu..." />
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <SkeletonCard key={n} />
            ))}
          </div>
        </Container>
      )}

      {data && (
        <>
          {/* Promotional Offers & Banners */}
          {data.offers.length > 0 && (
            <section aria-label="Promotional offers">
              <Container size="xl" className="pt-12">
                <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-terracotta">
                      Seasonal &amp; Everyday Offers
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-semibold text-ink sm:text-3xl">
                      Festive savings &amp; kitchen deals
                    </h2>
                  </div>
                </div>

                {/* Featured Image Offer Banners (e.g. Christmas Offer) */}
                {data.offers
                  .filter((o) => Boolean(o.imageUrl))
                  .map((offer) => {
                    const isCopied = copiedCode === offer.code;
                    return (
                      <div
                        key={offer.id}
                        className="mb-5 grid overflow-hidden rounded-3xl border border-terracotta/30 bg-forest text-oat shadow-md md:grid-cols-12"
                      >
                        <div className="aspect-[16/9] overflow-hidden bg-forest-dark md:col-span-5 md:aspect-auto md:h-full">
                          <img
                            src={offer.imageUrl!}
                            alt={offer.title}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex flex-col justify-between gap-5 p-6 sm:p-8 md:col-span-7">
                          <div>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-terracotta px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                              {offer.discountLabel}
                            </span>
                            <h3 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                              {offer.title}
                            </h3>
                            <p className="mt-2 max-w-xl text-sm leading-relaxed text-oat/85">
                              {offer.subtitle}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleCopyCode(offer.code)}
                              className="inline-flex items-center gap-2 rounded-xl border border-dashed border-oat/40 bg-white/10 px-4 py-2.5 text-xs font-bold tracking-wider text-white transition hover:bg-white hover:text-forest"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  Copied {offer.code}
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  Use Code: {offer.code}
                                </>
                              )}
                            </button>

                            {offer.ctaLabel &&
                              offer.ctaUrl &&
                              (offer.ctaUrl.startsWith("/") ? (
                                <Link
                                  to={offer.ctaUrl}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta px-4 py-2.5 text-xs font-bold text-white transition hover:bg-terracotta-dark"
                                >
                                  {offer.ctaLabel}
                                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </Link>
                              ) : (
                                <a
                                  href={offer.ctaUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta px-4 py-2.5 text-xs font-bold text-white transition hover:bg-terracotta-dark"
                                >
                                  {offer.ctaLabel}
                                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                {/* Crisp Text-Only Offer Cards */}
                {data.offers.some((o) => !o.imageUrl) && (
                  <div className="grid gap-4 md:grid-cols-2">
                    {data.offers
                      .filter((o) => !o.imageUrl)
                      .map((offer) => {
                        const isCopied = copiedCode === offer.code;
                        return (
                          <div
                            key={offer.id}
                            className="flex items-center justify-between gap-4 rounded-2xl border border-forest/15 bg-white p-5 shadow-sm"
                          >
                            <div className="min-w-0">
                              <span className="inline-block rounded-md bg-terracotta/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-terracotta">
                                {offer.discountLabel}
                              </span>
                              <h3 className="mt-2 font-display text-lg font-semibold text-ink">
                                {offer.title}
                              </h3>
                              <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                                {offer.subtitle}
                              </p>
                              {offer.ctaLabel && offer.ctaUrl && (
                                <div className="mt-2.5">
                                  {offer.ctaUrl.startsWith("/") ? (
                                    <Link
                                      to={offer.ctaUrl}
                                      className="inline-flex items-center gap-1 text-xs font-bold text-forest underline hover:text-terracotta"
                                    >
                                      {offer.ctaLabel}
                                    </Link>
                                  ) : (
                                    <a
                                      href={offer.ctaUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 text-xs font-bold text-forest underline hover:text-terracotta"
                                    >
                                      {offer.ctaLabel}
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleCopyCode(offer.code)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-dashed border-forest/40 bg-oat px-3.5 py-2.5 text-xs font-bold text-forest transition hover:bg-forest hover:text-oat"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  {offer.code}
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </Container>
            </section>
          )}

          {/* The Akshav Clean Kitchen Standard */}
          <section
            className="border-b border-forest/10 bg-white/70 py-10"
            aria-label="Our clean kitchen standards"
          >
            <Container size="xl">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex items-start gap-3.5 rounded-2xl border border-forest/10 bg-white p-4 shadow-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest/10 text-forest">
                    <Sprout className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-sm font-semibold text-ink">
                      Zero Maida &amp; Zero Sugar
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                      Whole-wheat, ragi, and millet bases sweetened naturally with dates.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-2xl border border-forest/10 bg-white p-4 shadow-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
                    <Droplets className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-sm font-semibold text-ink">
                      Cold-Pressed &amp; A2 Ghee
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                      Zero palm oil or refined seed oils, and never any reused cooking oil.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-2xl border border-forest/10 bg-white p-4 shadow-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest/10 text-forest">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-sm font-semibold text-ink">
                      Hygienic Home Kitchen
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                      Sanitized prep counters, stainless cookware, and tamper-evident eco packs.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 rounded-2xl border border-forest/10 bg-white p-4 shadow-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-terracotta/15 text-terracotta">
                    <Leaf className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-sm font-semibold text-ink">
                      Honest Macros &amp; Freshness
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                      Prepared fresh per order with transparent calories, protein, and ingredients.
                    </p>
                  </div>
                </div>
              </div>
            </Container>
          </section>

          {/* Food Category Sections */}
          {data.categories.length > 0 && (
            <section aria-label="Food categories">
              <Container size="xl" className="py-14">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-terracotta">
                      Browse by Category
                    </p>
                    <h2 className="mt-1 font-display text-3xl font-semibold text-ink">
                      Crafted across our kitchen stations
                    </h2>
                  </div>
                  <Link
                    to="/categories"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:text-terracotta"
                  >
                    All Categories
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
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
              </Container>
            </section>
          )}

          {/* Today's Special Products */}
          {data.todaysSpecials.length > 0 && (
            <section className="bg-oat-warm/60 py-14" aria-label="Today's specials">
              <Container size="xl">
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
                    See all specials <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>

                <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {data.todaysSpecials.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </Container>
            </section>
          )}

          {/* Bestselling Products */}
          {data.bestsellers.length > 0 && (
            <section aria-label="Bestselling products">
              <Container size="xl" className="py-14">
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
                    Explore all dishes <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>

                <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {data.bestsellers.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </Container>
            </section>
          )}

          {/* Customer Reviews Section */}
          {data.reviews.length > 0 && (
            <section
              className="border-t border-forest/10 bg-white py-14"
              aria-label="Customer reviews"
            >
              <Container size="xl">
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
                        <div
                          className="flex gap-1 text-terracotta"
                          aria-label={`${review.rating} stars`}
                        >
                          {Array.from({ length: review.rating }).map((_, idx) => (
                            <Star key={idx} className="h-4 w-4 fill-current" aria-hidden="true" />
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
              </Container>
            </section>
          )}

          {/* Conversion CTA Banner */}
          <section className="bg-oat-warm py-14" aria-label="Order call to action">
            <Container size="lg">
              <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-forest px-6 py-10 text-oat shadow-xl sm:px-10 md:flex-row md:items-center">
                <div className="max-w-xl">
                  <span className="text-xs font-bold uppercase tracking-widest text-terracotta">
                    Fresh From Our Home Kitchen
                  </span>
                  <h2 className="mt-2 font-display text-2xl font-semibold sm:text-3xl">
                    Craving clean comfort food without the guilt?
                  </h2>
                  <p className="mt-2 text-sm text-oat/80">
                    Explore today&apos;s fresh batch across {areaSummary}—every meal is prepared
                    only after you order.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Link to="/menu">
                    <Button
                      variant="secondary"
                      size="lg"
                      rightIcon={<ArrowRight className="h-4 w-4" />}
                    >
                      Browse Menu &amp; Order
                    </Button>
                  </Link>
                  <a
                    href={`https://wa.me/${(data.deliveryConfig?.whatsappNumber ?? "+917972413759").replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-12 items-center gap-2 rounded-xl border border-oat/25 px-5 text-sm font-semibold text-oat transition hover:bg-white/10"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    WhatsApp Us
                  </a>
                </div>
              </div>

              {/* Local Pune Delivery Presence */}
              <div className="mt-6 rounded-2xl border border-forest/10 bg-white/80 px-5 py-4 text-center sm:px-8">
                <p className="text-xs font-bold uppercase tracking-wider text-forest">
                  Local Cloud Kitchen Delivery in Pune
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted sm:text-sm">
                  Delivering fresh healthy breakfast, zero-maida stone-baked pizzas, fruit salads,
                  protein salads, baked chips &amp; dryfruit smoothies across{" "}
                  <strong className="font-semibold text-ink">{areaSummary}</strong> (self-pickup
                  also available at {siteSettings.contactAddress}).
                </p>
              </div>
            </Container>
          </section>
        </>
      )}
    </div>
  );
}
