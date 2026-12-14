import {
  ArrowDown,
  ArrowUp,
  CloudUpload,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import {
  Button,
  ConfirmDialog,
  Container,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  Textarea,
} from "../../components/ui";
import { useFormValidation, validators } from "../../hooks/useFormValidation";
import { useToast } from "../../hooks/useToast";
import { uploadProductImageToCloudinary } from "../../lib/adminProductsApi";
import {
  createCategory,
  deleteCategory,
  fetchAdminCategories,
  reorderCategories,
  toggleCategoryStatus,
  updateCategory,
} from "../../lib/categoryApi";
import type { AdminCategory } from "../../types/storefront";

const PRESET_IMAGES = [
  {
    label: "Breakfast",
    url: "/images/cheese-chilly-toast.jpg",
  },
  {
    label: "Pizza",
    url: "/images/farmhouse-pizza.jpg",
  },
  {
    label: "Shakes",
    url: "/images/banana-smoothie.jpg",
  },
  {
    label: "Snacks",
    url: "/images/masala-sweet-corn.jpg",
  },
  {
    label: "Fruit Salad",
    url: "/images/cat-fruit-salad.jpg",
  },
  {
    label: "Salad",
    url: "/images/cat-salad.jpg",
  },
  {
    label: "Chips",
    url: "/images/cat-chips.jpg",
  },
];

const INITIAL_FORM = {
  name: "",
  slug: "",
  description: "",
  imageUrl: "",
  sortOrder: "0",
};

function toSlugPreview(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function AdminCategoriesPage() {
  const { toast } = useToast();

  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<AdminCategory | null>(null);
  const [isActiveField, setIsActiveField] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminCategory | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const form = useFormValidation(INITIAL_FORM, {
    name: [
      validators.required("Category name is required."),
      validators.minLength(2, "Category name must be at least 2 characters."),
      validators.maxLength(60, "Category name must be 60 characters or fewer."),
      (val) =>
        /^[a-zA-Z0-9\s&-]+$/.test(val.trim())
          ? undefined
          : "Only letters, numbers, spaces, &, and hyphens are allowed.",
    ],
    slug: [
      (val) =>
        !val.trim() || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(val.trim().toLowerCase())
          ? undefined
          : "Slug must be lowercase letters, numbers, and hyphens.",
    ],
    description: [validators.maxLength(280)],
    imageUrl: [
      (val) => {
        const cleaned = val.trim();
        if (!cleaned) return undefined;
        if (cleaned.startsWith("/") || /^https?:\/\/.+/i.test(cleaned)) return undefined;
        return "Use a local path (/images/...) or http(s) URL.";
      },
    ],
    sortOrder: [
      (val) => {
        if (!val.trim()) return undefined;
        const parsed = Number(val);
        return Number.isInteger(parsed) && parsed >= 0
          ? undefined
          : "Display priority must be a non-negative integer.";
      },
    ],
  });

  const loadCategories = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchAdminCategories()
      .then(setCategories)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load admin categories.");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openCreateModal = () => {
    setEditingCategory(null);
    form.reset();
    form.setFieldValue("sortOrder", String(categories.length + 1));
    setIsActiveField(true);
    setModalOpen(true);
  };

  const openEditModal = (cat: AdminCategory) => {
    setEditingCategory(cat);
    form.reset();
    form.setFieldValue("name", cat.name);
    form.setFieldValue("slug", cat.slug);
    form.setFieldValue("description", cat.description ?? "");
    form.setFieldValue("imageUrl", cat.imageUrl ?? "");
    form.setFieldValue("sortOrder", String(cat.sortOrder));
    setIsActiveField(cat.isActive);
    setModalOpen(true);
  };

  const handleSaveCategory = form.handleSubmit(async (values) => {
    setSubmitting(true);
    try {
      const payload = {
        name: values.name.trim(),
        slug: values.slug.trim() ? values.slug.trim().toLowerCase() : toSlugPreview(values.name),
        description: values.description.trim() || null,
        imageUrl: values.imageUrl.trim() || null,
        sortOrder: Number(values.sortOrder || "0"),
        isActive: isActiveField,
      };

      if (editingCategory) {
        const updated = await updateCategory(editingCategory.id, payload);
        setCategories((prev) =>
          prev
            .map((item) => (item.id === updated.id ? updated : item))
            .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
        );
        toast.success(`Updated category "${updated.name}".`, "Saved");
      } else {
        const created = await createCategory(payload);
        setCategories((prev) =>
          [...prev, created].sort(
            (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
          )
        );
        toast.success(`Created category "${created.name}".`, "Category Added");
      }

      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save category.");
    } finally {
      setSubmitting(false);
    }
  });

  const handleToggleStatus = async (cat: AdminCategory) => {
    setBusyId(cat.id);
    try {
      const updated = await toggleCategoryStatus(cat.id, !cat.isActive);
      setCategories((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast.info(
        `"${updated.name}" is now ${updated.isActive ? "active on storefront" : "hidden from storefront"}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update category status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;

    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    setCategories(reordered);
    try {
      const updated = await reorderCategories(reordered.map((c) => c.id));
      setCategories(updated);
      toast.success("Display priority updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not reorder categories.");
      loadCategories();
    }
  };

  const handleImageFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Please select a JPEG, PNG, or WebP image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image file must be 5 MB or smaller.");
      return;
    }

    setUploadingImage(true);
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Could not read selected image file."));
        reader.readAsDataURL(file);
      });

      const res = await uploadProductImageToCloudinary(dataUri);
      form.setFieldValue("imageUrl", res.imageUrl);
      toast.success("Category image uploaded.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCategory(deleteTarget.id);
      setCategories((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      toast.success(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete category.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="bg-oat py-6 sm:py-8">
      <Container size="xl">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-forest/10 pb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-terracotta">
              Admin Menu Controls
            </span>
            <h2 className="mt-1 font-display text-2xl font-semibold text-ink">
              Product Categories
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Manage category visibility, imagery, and display priority across the storefront.
            </p>
          </div>
          <Button
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreateModal}
          >
            New Category
          </Button>
        </div>

        {error && (
          <div className="mt-6">
            <ErrorState
              title="Could not load categories"
              message={error}
              onRetry={loadCategories}
            />
          </div>
        )}

        {loading && (
          <div className="mt-6">
            <LoadingState message="Loading kitchen categories..." />
          </div>
        )}

        {!loading && !error && categories.length === 0 && (
          <div className="mt-6">
            <EmptyState
              title="No categories configured"
              description="Add your first category such as Healthy Breakfast or Healthy Snacks."
              action={
                <Button variant="primary" onClick={openCreateModal}>
                  Create Category
                </Button>
              }
            />
          </div>
        )}

        {!loading && !error && categories.length > 0 && (
          <div className="mt-6 space-y-3">
            {categories.map((cat, idx) => (
              <div
                key={cat.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-forest/10 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-4">
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      aria-label={`Move ${cat.name} up`}
                      className="rounded-md border border-forest/15 p-1 text-ink-muted hover:border-forest hover:text-forest disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === categories.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      aria-label={`Move ${cat.name} down`}
                      className="rounded-md border border-forest/15 p-1 text-ink-muted hover:border-forest hover:text-forest disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-oat-warm">
                    {cat.imageUrl ? (
                      <img
                        src={cat.imageUrl}
                        alt={cat.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-ink-muted">
                        <ImageIcon className="h-5 w-5" />
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-oat-warm px-2 py-0.5 text-[11px] font-bold text-forest">
                        #{cat.sortOrder}
                      </span>
                      <h2 className="font-display text-lg font-semibold text-ink">{cat.name}</h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          cat.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-stone-200 text-stone-700"
                        }`}
                      >
                        {cat.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Slug: <code>{cat.slug}</code> · {cat.productCount} product(s)
                    </p>
                    {cat.description && (
                      <p className="mt-1 line-clamp-1 text-xs text-ink-muted">{cat.description}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    loading={busyId === cat.id}
                    leftIcon={
                      cat.isActive ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )
                    }
                    onClick={() => handleToggleStatus(cat)}
                  >
                    {cat.isActive ? "Deactivate" : "Activate"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                    onClick={() => openEditModal(cat)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteTarget(cat)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Container>

      {/* Create / Edit Category Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCategory ? `Edit "${editingCategory.name}"` : "Create Product Category"}
        description="Category names must be unique across Akshav Healthy Cafe."
        size="lg"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="admin-category-form"
              variant="primary"
              size="sm"
              loading={submitting}
            >
              {editingCategory ? "Save Changes" : "Create Category"}
            </Button>
          </>
        }
      >
        <form
          id="admin-category-form"
          className="space-y-4"
          onSubmit={handleSaveCategory}
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Category Name"
              placeholder="Healthy Bowls"
              required
              value={form.values.name}
              onChange={(e) => {
                const nextName = e.target.value;
                form.setFieldValue("name", nextName);
                if (!editingCategory) {
                  form.setFieldValue("slug", toSlugPreview(nextName));
                }
              }}
              onBlur={() => form.handleBlur("name")}
              error={form.errors.name}
            />
            <Input
              label="URL Slug"
              placeholder="healthy-bowls"
              hint="Auto-generated if left blank"
              value={form.values.slug}
              onChange={(e) => form.setFieldValue("slug", e.target.value)}
              onBlur={() => form.handleBlur("slug")}
              error={form.errors.slug}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Display Priority (Order)"
              type="number"
              min={0}
              value={form.values.sortOrder}
              onChange={(e) => form.setFieldValue("sortOrder", e.target.value)}
              onBlur={() => form.handleBlur("sortOrder")}
              error={form.errors.sortOrder}
            />
            <Input
              label="Category Image Path / URL"
              placeholder="/images/hero-cafe.jpg"
              value={form.values.imageUrl}
              onChange={(e) => form.setFieldValue("imageUrl", e.target.value)}
              onBlur={() => form.handleBlur("imageUrl")}
              error={form.errors.imageUrl}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-ink-muted">Quick category image:</span>
              {PRESET_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => form.setFieldValue("imageUrl", img.url)}
                  className="rounded-lg border border-forest/15 bg-white px-2.5 py-1 text-xs font-medium text-forest hover:border-forest"
                >
                  {img.label}
                </button>
              ))}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-forest bg-forest px-3 py-1.5 text-xs font-semibold text-oat transition hover:bg-forest-dark">
              <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
              {uploadingImage ? "Uploading..." : "Upload Image"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingImage}
                onChange={(e) => void handleImageFileSelect(e)}
                className="sr-only"
              />
            </label>
          </div>

          {form.values.imageUrl.trim() && (
            <div className="h-32 w-52 overflow-hidden rounded-xl border border-forest/10 bg-oat-warm">
              <img
                src={form.values.imageUrl.trim()}
                alt="Category preview"
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <Textarea
            label="Description"
            placeholder="Brief description shown to customers..."
            maxLength={280}
            showCount
            value={form.values.description}
            onChange={(e) => form.setFieldValue("description", e.target.value)}
            onBlur={() => form.handleBlur("description")}
            error={form.errors.description}
          />

          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={isActiveField}
              onChange={(e) => setIsActiveField(e.target.checked)}
              className="h-4 w-4 accent-forest"
            />
            Active and visible on customer homepage &amp; menu
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        tone="danger"
        title={`Delete "${deleteTarget?.name ?? ""}"?`}
        description="Categories with assigned products cannot be deleted—deactivate them instead so existing products remain intact."
        confirmLabel="Delete Category"
      />
    </div>
  );
}
