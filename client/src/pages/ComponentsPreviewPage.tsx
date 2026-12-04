import { Leaf, Search, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  Button,
  ConfirmDialog,
  Container,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  Pagination,
  Select,
  Skeleton,
  SkeletonCard,
  Spinner,
  Textarea,
} from "../components/ui";
import { useFormValidation, validators } from "../hooks/useFormValidation";
import { useToast } from "../hooks/useToast";

const INITIAL_FORM = {
  fullName: "",
  email: "",
  phone: "",
  preference: "",
  notes: "",
};

export default function ComponentsPreviewPage() {
  const { toast } = useToast();

  const [buttonLoading, setButtonLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dangerConfirmOpen, setDangerConfirmOpen] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(2);

  const form = useFormValidation(INITIAL_FORM, {
    fullName: [validators.required("Please enter your full name."), validators.minLength(2)],
    email: [validators.required("Email is required."), validators.email()],
    phone: [validators.phone()],
    preference: [validators.required("Please select a meal preference.")],
    notes: [validators.maxLength(160)],
  });

  const handleSimulatedSave = () => {
    setButtonLoading(true);
    window.setTimeout(() => {
      setButtonLoading(false);
      toast.success("Sample action completed cleanly.", "Saved");
    }, 900);
  };

  const handleDangerConfirm = () => {
    setConfirmLoading(true);
    window.setTimeout(() => {
      setConfirmLoading(false);
      setDangerConfirmOpen(false);
      toast.warning("Confirmed destructive action.", "Removed");
    }, 700);
  };

  return (
    <div className="py-10">
      <Container size="xl">
        <div className="border-b border-forest/15 pb-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-forest/10 px-3 py-1 text-xs font-semibold text-forest">
            <Leaf className="h-3.5 w-3.5" />
            Development UI Kit
          </span>
          <h1 className="mt-3 font-display text-3xl font-semibold text-ink sm:text-4xl">
            Akshav Healthy Cafe — Shared UI Components
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">
            Reusable, typed, accessible React + Tailwind CSS primitives shared across customer
            storefront pages and the owner admin dashboard.
          </p>
        </div>

        <div className="mt-8 space-y-10">
          {/* 1. Buttons */}
          <section className="rounded-2xl border border-forest/10 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-ink">1. Buttons</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Variants, sizes, leading/trailing icons, and loading spinner states.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button variant="primary" leftIcon={<Sparkles className="h-4 w-4" />}>
                Primary
              </Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger" leftIcon={<Trash2 className="h-4 w-4" />}>
                Danger
              </Button>
              <Button
                variant="primary"
                loading={buttonLoading}
                loadingText="Saving..."
                onClick={handleSimulatedSave}
              >
                Test Loading
              </Button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button size="sm" variant="outline">
                Small Button
              </Button>
              <Button size="md" variant="outline">
                Medium Button
              </Button>
              <Button size="lg" variant="outline">
                Large Button
              </Button>
            </div>
          </section>

          {/* 2. Form Controls & Reusable Validation */}
          <section className="rounded-2xl border border-forest/10 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-ink">
              2. Inputs, Select, Textarea &amp; Form Validation
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Accessible labels, hints, error alerts, character counters, and{" "}
              <code>useFormValidation</code> hook.
            </p>

            <form
              className="mt-5 grid gap-4 sm:grid-cols-2"
              noValidate
              onSubmit={form.handleSubmit((values) => {
                toast.success(
                  `Validated form for ${values.fullName} (${values.preference}).`,
                  "Form Valid"
                );
                form.reset();
              })}
            >
              <Input
                label="Full Name"
                placeholder="Priya Nair"
                required
                value={form.values.fullName}
                onChange={(e) => form.setFieldValue("fullName", e.target.value)}
                onBlur={() => form.handleBlur("fullName")}
                error={form.errors.fullName}
              />

              <Input
                label="Email Address"
                type="email"
                placeholder="priya@example.com"
                required
                value={form.values.email}
                onChange={(e) => form.setFieldValue("email", e.target.value)}
                onBlur={() => form.handleBlur("email")}
                error={form.errors.email}
              />

              <Input
                label="Mobile Number"
                placeholder="7972413759"
                hint="Optional 10-digit Indian mobile number"
                leftAddon={<Search className="h-4 w-4" />}
                value={form.values.phone}
                onChange={(e) => form.setFieldValue("phone", e.target.value)}
                onBlur={() => form.handleBlur("phone")}
                error={form.errors.phone}
              />

              <Select
                label="Dietary Preference"
                required
                placeholder="Choose preference..."
                value={form.values.preference}
                onChange={(e) => form.setFieldValue("preference", e.target.value)}
                onBlur={() => form.handleBlur("preference")}
                error={form.errors.preference}
                options={[
                  { value: "pure-veg", label: "Pure Vegetarian" },
                  { value: "high-protein", label: "High Protein (Veg + Egg)" },
                  { value: "non-veg", label: "Non-Vegetarian" },
                ]}
              />

              <Textarea
                containerClassName="sm:col-span-2"
                label="Kitchen Instructions"
                placeholder="Less oil, extra microgreens, no refined sugar..."
                maxLength={160}
                showCount
                value={form.values.notes}
                onChange={(e) => form.setFieldValue("notes", e.target.value)}
                onBlur={() => form.handleBlur("notes")}
                error={form.errors.notes}
              />

              <div className="flex flex-wrap gap-3 sm:col-span-2">
                <Button type="submit" variant="primary">
                  Validate &amp; Submit
                </Button>
                <Button type="button" variant="ghost" onClick={form.reset}>
                  Reset Form
                </Button>
              </div>
            </form>
          </section>

          {/* 3. Modals, Confirmation Dialogs & Toasts */}
          <section className="rounded-2xl border border-forest/10 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-ink">
              3. Modals, Confirmation Dialogs &amp; Toasts
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Keyboard-accessible Escape close, focus restoration, and live toast notifications.
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <Button variant="outline" onClick={() => setModalOpen(true)}>
                Open Modal
              </Button>
              <Button variant="outline" onClick={() => setConfirmOpen(true)}>
                Open Confirm Dialog
              </Button>
              <Button variant="danger" onClick={() => setDangerConfirmOpen(true)}>
                Open Danger Confirm
              </Button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => toast.success("Order status updated.", "Success")}
              >
                Success Toast
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => toast.info("Kitchen opens at 7:30 AM.", "Info")}
              >
                Info Toast
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => toast.warning("Paneer stock is running low.", "Low Stock")}
              >
                Warning Toast
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => toast.error("Could not process request.", "Error")}
              >
                Error Toast
              </Button>
            </div>
          </section>

          {/* 4. Loading & Skeleton States */}
          <section className="rounded-2xl border border-forest/10 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-ink">
              4. Loading Indicators &amp; Skeleton Loaders
            </h2>
            <div className="mt-5 grid gap-6 lg:grid-cols-3">
              <div className="space-y-4">
                <div className="flex items-center gap-4 rounded-xl border border-forest/10 bg-oat p-4">
                  <Spinner size="sm" />
                  <Spinner size="md" tone="terracotta" />
                  <Spinner size="lg" />
                </div>
                <LoadingState message="Loading kitchen menu..." />
              </div>

              <SkeletonCard />

              <div className="space-y-3 rounded-2xl border border-forest/10 bg-oat p-5">
                <div className="flex items-center gap-3">
                  <Skeleton variant="circle" className="h-12 w-12" />
                  <div className="flex-1 space-y-2">
                    <Skeleton variant="text" className="w-2/3" />
                    <Skeleton variant="text" className="w-1/2" />
                  </div>
                </div>
                <Skeleton className="h-24 w-full" />
              </div>
            </div>
          </section>

          {/* 5. Empty & Error States */}
          <section className="rounded-2xl border border-forest/10 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-ink">
              5. Empty &amp; Error States
            </h2>
            <div className="mt-5 grid gap-6 md:grid-cols-2">
              <EmptyState
                title="No matching items yet"
                description="Try adjusting your filters or clearing your search query."
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toast.info("Filters cleared.")}
                  >
                    Clear Filters
                  </Button>
                }
              />
              <ErrorState
                title="Unable to reach kitchen server"
                message="Please check your connection and try loading the menu again."
                onRetry={() => toast.info("Retrying connection...")}
              />
            </div>

            <div className="mt-4">
              <ErrorState
                variant="inline"
                title="Coupon check failed"
                message="Minimum order value of ₹299 is required."
                onRetry={() => toast.info("Rechecking coupon...")}
              />
            </div>
          </section>

          {/* 6. Pagination */}
          <section className="rounded-2xl border border-forest/10 bg-white p-6 shadow-sm">
            <h2 className="font-display text-xl font-semibold text-ink">6. Pagination</h2>
            <div className="mt-4 rounded-xl border border-forest/10 bg-oat p-4">
              <Pagination
                currentPage={currentPage}
                totalPages={12}
                totalItems={118}
                pageSize={10}
                onPageChange={(page) => setCurrentPage(page)}
              />
            </div>
          </section>
        </div>
      </Container>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Reusable Modal Dialog"
        description="Supports keyboard Escape closing, backdrop dismiss, and sticky footer actions."
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setModalOpen(false);
                toast.success("Modal action confirmed.");
              }}
            >
              Save Changes
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-ink-muted">
          Use this modal component across Akshav Healthy Cafe for product quick-views, saved address
          editors, and admin order inspection dialogs.
        </p>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          toast.success("Action confirmed.");
        }}
        title="Confirm kitchen update?"
        description="This will update availability across the storefront immediately."
        confirmLabel="Yes, Update"
      />

      <ConfirmDialog
        open={dangerConfirmOpen}
        onClose={() => setDangerConfirmOpen(false)}
        onConfirm={handleDangerConfirm}
        loading={confirmLoading}
        tone="danger"
        title="Delete draft item?"
        description="This action cannot be undone. All variant pricing for this item will be permanently removed."
        confirmLabel="Delete Item"
      />
    </div>
  );
}
