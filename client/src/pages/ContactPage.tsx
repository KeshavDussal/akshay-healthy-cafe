import {
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  Store,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import SeoHead from "../components/SeoHead";
import { Button, Container, Input, Textarea } from "../components/ui";
import { useWebsiteSettings } from "../hooks/useWebsiteSettings";
import {
  buildBreadcrumbSchema,
  buildLocalAreaSummary,
  buildLocalRestaurantSchema,
} from "../lib/seo";

const INQUIRY_TOPICS = [
  "Order & Delivery Support",
  "Monthly Smoothie / Meal Subscriptions",
  "Party & Office Bulk Catering",
  "Feedback or Partnership",
] as const;

export default function ContactPage() {
  const { settings } = useWebsiteSettings();
  const whatsappDigits = settings.whatsappNumber.replace(/\D/g, "") || "917972413759";
  const telHref = settings.contactPhone.replace(/[^\d+]/g, "") || "+917972413759";

  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [topic, setTopic] = useState<string>(INQUIRY_TOPICS[0]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError("Please enter your name.");
      return;
    }
    if (contact.trim().length < 5) {
      setError("Please enter your phone number or email address so we can reply.");
      return;
    }
    if (message.trim().length < 10) {
      setError("Please enter a short message (at least 10 characters).");
      return;
    }

    setSubmitted(true);
  };

  const whatsappPrefillUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    `Hi ${settings.cafeName}, my name is ${name.trim() || "a customer"} (${contact.trim()}).\nTopic: ${topic}\n\n${message.trim()}`
  )}`;

  return (
    <div className="bg-oat">
      <SeoHead
        title={`Contact & Pickup Location in Pune | ${settings.cafeName}`}
        description={`Contact ${settings.cafeName} on WhatsApp (${settings.whatsappNumber}) or phone (${settings.contactPhone}). Pickup at ${settings.contactAddress}, delivering across ${buildLocalAreaSummary(settings.serviceAreas)}.`}
        canonicalPath="/contact"
        keywords="contact Akshav Healthy Cafe Pune, healthy food kitchen pickup Pune, WhatsApp order healthy cafe Pune"
        structuredData={[
          buildLocalRestaurantSchema(settings),
          buildBreadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Contact Us", path: "/contact" },
          ]),
        ]}
      />
      {/* Header Banner */}
      <section className="bg-forest text-oat">
        <Container size="xl" className="py-12 sm:py-16">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-oat/20 bg-white/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-oat">
              <MessageCircle className="h-3.5 w-3.5 text-terracotta" aria-hidden="true" />
              Direct Kitchen Support
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-5xl">
              Contact {settings.cafeName}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-oat/85 sm:text-base">
              Questions about ingredients, daily smoothie subscriptions, party quotes, or an active
              order? Reach our home cloud kitchen team directly—no automated call queues.
            </p>
          </div>
        </Container>
      </section>

      {/* Main Content */}
      <section className="py-12 sm:py-16">
        <Container size="xl" className="grid gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left: Direct Kitchen Channels */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-3xl border border-forest/10 bg-white p-6 shadow-sm">
              <h2 className="font-display text-xl font-bold text-ink">Reach Us Directly</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Fastest response on WhatsApp or phone during kitchen hours.
              </p>

              <div className="mt-5 space-y-4">
                <a
                  href={`tel:${telHref}`}
                  className="flex items-start gap-3.5 rounded-2xl border border-forest/10 bg-oat/50 p-4 transition hover:border-forest"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest text-oat">
                    <Phone className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-terracotta">
                      Phone Desk
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">{settings.contactPhone}</p>
                    <p className="text-xs text-ink-muted">Call for urgent order or pickup help</p>
                  </div>
                </a>

                <a
                  href={`https://wa.me/${whatsappDigits}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-start gap-3.5 rounded-2xl border border-forest/10 bg-oat/50 p-4 transition hover:border-forest"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white">
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      WhatsApp Kitchen Desk
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-ink">
                      {settings.whatsappNumber}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Chat for custom meal requests &amp; bulk pricing
                    </p>
                  </div>
                </a>

                <a
                  href={`mailto:${settings.contactEmail}`}
                  className="flex items-start gap-3.5 rounded-2xl border border-forest/10 bg-oat/50 p-4 transition hover:border-forest"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-terracotta text-white">
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-terracotta">
                      Email Support
                    </p>
                    <p className="mt-0.5 break-all text-sm font-semibold text-ink">
                      {settings.contactEmail}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Corporate tie-ups, feedback &amp; event inquiries
                    </p>
                  </div>
                </a>
              </div>
            </div>

            <div className="rounded-3xl border border-forest/10 bg-white p-6 shadow-sm">
              <h2 className="font-display text-lg font-bold text-ink">
                Kitchen Address &amp; Hours
              </h2>
              <div className="mt-4 space-y-3 text-sm text-ink-muted">
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-ink">Home Cloud Kitchen</p>
                    <p>{settings.contactAddress}</p>
                  </div>
                </div>

                {settings.isPickupEnabled && settings.pickupAddress && (
                  <div className="flex items-start gap-2.5">
                    <Store className="mt-0.5 h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-ink">Self-Pickup Counter</p>
                      <p>{settings.pickupAddress}</p>
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-ink">Operating Hours</p>
                    <p>{settings.operatingHours}</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-ink">Active Delivery Zones</p>
                    <p>{settings.serviceAreas.join(" · ")}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Direct Inquiry Builder */}
          <div className="rounded-3xl border border-forest/10 bg-white p-6 shadow-sm sm:p-8 lg:col-span-7">
            {!submitted ? (
              <>
                <span className="text-xs font-bold uppercase tracking-widest text-terracotta">
                  Quick Message
                </span>
                <h2 className="mt-1 font-display text-2xl font-bold text-ink">Send us a note</h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Share what you need—your message prepares an instant WhatsApp &amp; email-ready
                  summary for our kitchen team.
                </p>

                {error && (
                  <div
                    role="alert"
                    className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
                  >
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Your Name *"
                      placeholder="Priya Nair"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                    <Input
                      label="Phone or Email *"
                      placeholder="+91 98765 43210 or email"
                      required
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contact-topic"
                      className="mb-1.5 block text-sm font-semibold text-ink"
                    >
                      Topic
                    </label>
                    <select
                      id="contact-topic"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="w-full rounded-xl border border-forest/20 bg-white px-3.5 py-2.5 text-sm text-ink focus:border-forest focus:outline-none"
                    >
                      {INQUIRY_TOPICS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <Textarea
                    label="How can we help? *"
                    rows={5}
                    required
                    placeholder="Ask about custom ingredients, subscription schedules, party quotes, or delivery timing..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    rightIcon={<Send className="h-4 w-4" />}
                  >
                    Prepare Message for Kitchen Team
                  </Button>
                </form>
              </>
            ) : (
              <div className="py-6">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-display text-2xl font-bold text-ink">
                  Your message is ready to send
                </h2>
                <p className="mt-2 text-sm text-ink-muted">
                  Send it straight to our WhatsApp Kitchen Desk for the fastest response, or email
                  us directly at{" "}
                  <a
                    href={`mailto:${settings.contactEmail}`}
                    className="font-semibold text-forest underline"
                  >
                    {settings.contactEmail}
                  </a>
                  .
                </p>

                <div className="mt-5 rounded-2xl border border-forest/10 bg-oat/70 p-4 text-xs text-ink">
                  <p className="font-bold uppercase tracking-wider text-terracotta">{topic}</p>
                  <p className="mt-1 font-semibold">
                    {name} · {contact}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-ink-muted">{message}</p>
                </div>

                <div className="mt-6 flex flex-wrap gap-3">
                  <a href={whatsappPrefillUrl} target="_blank" rel="noreferrer">
                    <Button
                      type="button"
                      variant="primary"
                      leftIcon={<MessageCircle className="h-4 w-4" />}
                    >
                      Send via WhatsApp
                    </Button>
                  </a>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setSubmitted(false);
                      setMessage("");
                    }}
                  >
                    Edit Message
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Container>
      </section>
    </div>
  );
}
