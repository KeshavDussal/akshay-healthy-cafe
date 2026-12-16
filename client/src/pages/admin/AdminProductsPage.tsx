import {
  Check,
  CheckCircle2,
  CloudUpload,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  MoreVertical,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import AdminProductPreview from "../../components/AdminProductPreview";
import DietBadge from "../../components/DietBadge";
import {
  Button,
  ConfirmDialog,
  Container,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Pagination,
  Select,
  Skeleton,
  Textarea,
} from "../../components/ui";
import { useToast } from "../../hooks/useToast";
import {
  createAdminProduct,
  deleteAdminProduct,
  fetchAdminProducts,
  fetchCloudinaryUploadConfig,
  toggleAdminProductStatus,
  updateAdminProduct,
  uploadProductImageToCloudinary,
} from "../../lib/adminProductsApi";
import { fetchAdminCategories } from "../../lib/categoryApi";
import type {
  AdminAddonInput,
  AdminProductPayload,
  AdminProductRecord,
  AdminProductsResponse,
  AdminProductStatusFilter,
  AdminVariantInput,
  CloudinaryUploadConfig,
} from "../../types/adminProducts";
import type { AdminCategory, DietType } from "../../types/storefront";

const PRESET_IMAGES = [
  {
    label: "Avocado Toast",
    url: "/images/hero-avocado-toast.jpg",
  },
  {
    label: "Breakfast",
    url: "/images/cheese-chilly-toast.jpg",
  },
  {
    label: "Pizza",
    url: "/images/farmhouse-pizza.jpg",
  },
  {
    label: "Paneer Pizza",
    url: "/images/paneer-onion-pizza.jpg",
  },
  {
    label: "Smoothie",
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

interface ProductFormState {
  categoryId: string;
  name: string;
  slug: string;
  description: string;
  ingredients: string[];
  dietType: DietType;
  imageUrl: string;
  basePrice: string;
  discountedPrice: string;
  isActive: boolean;
  isAvailable: boolean;
  isTodaysSpecial: boolean;
  isBestseller: boolean;
  dailyStockLimit: string;
  prepTimeMins: string;
  preparationNote: string;
  calories: string;
  proteinGrams: string;
  variants: Array<{
    id?: string;
    label: string;
    price: string;
    discountedPrice: string;
    isDefault: boolean;
    isAvailable: boolean;
  }>;
  addons: Array<{
    id?: string;
    name: string;
    price: string;
    dietType: DietType;
    isAvailable: boolean;
  }>;
}

function createEmptyForm(defaultCategoryId = ""): ProductFormState {
  return {
    categoryId: defaultCategoryId,
    name: "",
    slug: "",
    description: "",
    ingredients: [],
    dietType: "VEG",
    imageUrl:
      "https://res.cloudinary.com/ieexmllk/image/upload/v1796619131/akshav-cafe/products/hero-cafe.jpg",
    basePrice: "",
    discountedPrice: "",
    isActive: true,
    isAvailable: true,
    isTodaysSpecial: false,
    isBestseller: false,
    dailyStockLimit: "",
    prepTimeMins: "15",
    preparationNote: "",
    calories: "",
    proteinGrams: "",
    variants: [],
    addons: [],
  };
}

function toSlugPreview(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function productToFormState(product: AdminProductRecord): ProductFormState {
  return {
    categoryId: product.categoryId,
    name: product.name,
    slug: product.slug,
    description: product.description,
    ingredients: [...product.ingredients],
    dietType: product.dietType,
    imageUrl: product.imageUrl,
    basePrice: String(product.basePrice),
    discountedPrice: product.discountedPrice !== null ? String(product.discountedPrice) : "",
    isActive: product.isActive,
    isAvailable: product.isAvailable,
    isTodaysSpecial: product.isTodaysSpecial,
    isBestseller: product.isBestseller,
    dailyStockLimit: product.dailyStockLimit !== null ? String(product.dailyStockLimit) : "",
    prepTimeMins: String(product.prepTimeMins),
    preparationNote: product.preparationNote ?? "",
    calories: product.calories !== null ? String(product.calories) : "",
    proteinGrams: product.proteinGrams !== null ? String(product.proteinGrams) : "",
    variants: product.variants.map((v) => ({
      id: v.id,
      label: v.label,
      price: String(v.price),
      discountedPrice: v.discountedPrice !== null ? String(v.discountedPrice) : "",
      isDefault: v.isDefault,
      isAvailable: v.isAvailable,
    })),
    addons: product.addons.map((a) => ({
      id: a.id,
      name: a.name,
      price: String(a.price),
      dietType: a.dietType,
      isAvailable: a.isAvailable,
    })),
  };
}

export default function AdminProductsPage() {
  const { toast } = useToast();

  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [uploadConfig, setUploadConfig] = useState<CloudinaryUploadConfig | null>(null);

  const [products, setProducts] = useState<AdminProductRecord[]>([]);
  const [counts, setCounts] = useState<AdminProductsResponse["counts"] | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [dietFilter, setDietFilter] = useState<"ALL" | DietType>("ALL");
  const [statusFilter, setStatusFilter] = useState<AdminProductStatusFilter>("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<"edit" | "preview">("edit");
  const [editingProduct, setEditingProduct] = useState<AdminProductRecord | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState<ProductFormState>(() => createEmptyForm());
  const [newIngredient, setNewIngredient] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Standalone Preview Modal
  const [previewTarget, setPreviewTarget] = useState<AdminProductRecord | null>(null);

  // Delete / Deactivate Confirm Dialog
  const [deleteTarget, setDeleteTarget] = useState<AdminProductRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Row 3-dots actions dropdown
  const [openMenuProductId, setOpenMenuProductId] = useState<string | null>(null);

  useEffect(() => {
    if (!openMenuProductId) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-product-actions-menu]")) {
        setOpenMenuProductId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenMenuProductId(null);
      }
    };
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuProductId]);

  const loadMetadata = useCallback(async () => {
    try {
      const [cats, cfg] = await Promise.all([
        fetchAdminCategories(),
        fetchCloudinaryUploadConfig().catch(() => null),
      ]);
      setCategories(cats);
      if (cfg) setUploadConfig(cfg);
    } catch {
      // Category load failure surfaces if list loads; keep graceful
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminProducts({
        page,
        limit: 12,
        search: appliedSearch,
        categoryId: categoryFilter,
        dietType: dietFilter,
        status: statusFilter,
      });
      setProducts(res.items);
      setCounts(res.counts);
      setTotalItems(res.pagination.totalItems);
      setTotalPages(res.pagination.totalPages);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load products.");
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, categoryFilter, dietFilter, page, statusFilter]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setSlugTouched(false);
    setForm(createEmptyForm(categories[0]?.id ?? ""));
    setNewIngredient("");
    setFormError(null);
    setModalTab("edit");
    setModalOpen(true);
  };

  const openEditModal = (product: AdminProductRecord) => {
    setEditingProduct(product);
    setSlugTouched(true);
    setForm(productToFormState(product));
    setNewIngredient("");
    setFormError(null);
    setModalTab("edit");
    setModalOpen(true);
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
    setFormError(null);
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Could not read selected image file."));
        reader.readAsDataURL(file);
      });

      const res = await uploadProductImageToCloudinary(dataUri);
      setForm((prev) => ({ ...prev, imageUrl: res.imageUrl }));
      toast.success("Image uploaded to Cloudinary.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Cloudinary upload failed.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddIngredient = () => {
    const trimmed = newIngredient.trim();
    if (!trimmed) return;
    if (form.ingredients.some((i) => i.toLowerCase() === trimmed.toLowerCase())) {
      toast.info(`"${trimmed}" is already added.`);
      return;
    }
    setForm((prev) => ({ ...prev, ingredients: [...prev.ingredients, trimmed] }));
    setNewIngredient("");
  };

  const handleAddVariant = () => {
    setForm((prev) => ({
      ...prev,
      variants: [
        ...prev.variants,
        {
          label: "",
          price: prev.basePrice || "199",
          discountedPrice: "",
          isDefault: prev.variants.length === 0,
          isAvailable: true,
        },
      ],
    }));
  };

  const handleAddAddon = () => {
    setForm((prev) => ({
      ...prev,
      addons: [
        ...prev.addons,
        {
          name: "",
          price: "40",
          dietType: "VEG",
          isAvailable: true,
        },
      ],
    }));
  };

  const buildValidatedPayload = (): AdminProductPayload | null => {
    if (!form.categoryId) {
      setFormError("Please select a category.");
      return null;
    }
    if (form.name.trim().length < 2) {
      setFormError("Product name must be at least 2 characters.");
      return null;
    }
    if (form.description.trim().length < 10) {
      setFormError("Product description must be at least 10 characters.");
      return null;
    }
    if (form.ingredients.length === 0) {
      setFormError("Add at least one ingredient.");
      return null;
    }
    if (!form.imageUrl.trim()) {
      setFormError("Provide or upload a product image URL.");
      return null;
    }

    const basePriceNum = Number(form.basePrice);
    if (!Number.isInteger(basePriceNum) || basePriceNum < 1) {
      setFormError("Selling price must be a whole number of at least ₹1.");
      return null;
    }

    const discountedNum = form.discountedPrice.trim() !== "" ? Number(form.discountedPrice) : null;
    if (discountedNum !== null) {
      if (!Number.isInteger(discountedNum) || discountedNum < 1 || discountedNum >= basePriceNum) {
        setFormError(`Discounted price must be a whole number lower than ₹${basePriceNum}.`);
        return null;
      }
    }

    const dailyLimitNum = form.dailyStockLimit.trim() !== "" ? Number(form.dailyStockLimit) : null;
    if (dailyLimitNum !== null && (!Number.isInteger(dailyLimitNum) || dailyLimitNum < 1)) {
      setFormError("Daily stock limit must be at least 1 portion (or leave blank for unlimited).");
      return null;
    }

    const parsedVariants: AdminVariantInput[] = [];
    for (let i = 0; i < form.variants.length; i++) {
      const v = form.variants[i];
      if (!v.label.trim()) {
        setFormError(`Variant #${i + 1} needs a portion label.`);
        return null;
      }
      const vPrice = Number(v.price);
      if (!Number.isInteger(vPrice) || vPrice < 1) {
        setFormError(`Variant "${v.label}" price must be a whole number >= ₹1.`);
        return null;
      }
      const vDisc = v.discountedPrice.trim() !== "" ? Number(v.discountedPrice) : null;
      if (vDisc !== null && (!Number.isInteger(vDisc) || vDisc < 1 || vDisc >= vPrice)) {
        setFormError(`Discounted price for "${v.label}" must be lower than ₹${vPrice}.`);
        return null;
      }
      parsedVariants.push({
        ...(v.id ? { id: v.id } : {}),
        label: v.label.trim(),
        price: vPrice,
        discountedPrice: vDisc,
        isDefault: v.isDefault,
        isAvailable: v.isAvailable,
        sortOrder: i,
      });
    }

    const parsedAddons: AdminAddonInput[] = [];
    for (let i = 0; i < form.addons.length; i++) {
      const a = form.addons[i];
      if (!a.name.trim()) {
        setFormError(`Add-on #${i + 1} needs a name.`);
        return null;
      }
      const aPrice = Number(a.price);
      if (!Number.isInteger(aPrice) || aPrice < 0) {
        setFormError(`Add-on "${a.name}" price must be a whole number >= ₹0.`);
        return null;
      }
      parsedAddons.push({
        ...(a.id ? { id: a.id } : {}),
        name: a.name.trim(),
        price: aPrice,
        dietType: a.dietType,
        isAvailable: a.isAvailable,
      });
    }

    return {
      categoryId: form.categoryId,
      name: form.name.trim(),
      ...(form.slug.trim() ? { slug: form.slug.trim().toLowerCase() } : {}),
      description: form.description.trim(),
      ingredients: form.ingredients,
      dietType: form.dietType,
      imageUrl: form.imageUrl.trim(),
      basePrice: basePriceNum,
      discountedPrice: discountedNum,
      isActive: form.isActive,
      isAvailable: form.isAvailable,
      isTodaysSpecial: form.isTodaysSpecial,
      isBestseller: form.isBestseller,
      dailyStockLimit: dailyLimitNum,
      prepTimeMins: Math.max(1, Number(form.prepTimeMins) || 15),
      preparationNote: form.preparationNote.trim() || null,
      calories: form.calories.trim() !== "" ? Number(form.calories) : null,
      proteinGrams: form.proteinGrams.trim() !== "" ? Number(form.proteinGrams) : null,
      variants: parsedVariants,
      addons: parsedAddons,
    };
  };

  const handleSaveProduct = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const payload = buildValidatedPayload();
    if (!payload) return;

    setSubmitting(true);
    try {
      if (editingProduct) {
        const res = await updateAdminProduct(editingProduct.id, payload);
        toast.success(res.message);
      } else {
        const res = await createAdminProduct(payload);
        toast.success(res.message);
      }
      setModalOpen(false);
      await loadProducts();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not save product.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickToggle = async (
    product: AdminProductRecord,
    patch: { isActive?: boolean; isAvailable?: boolean }
  ) => {
    try {
      const res = await toggleAdminProductStatus(product.id, patch);
      setProducts((prev) => prev.map((p) => (p.id === product.id ? res.product : p)));
      toast.success(res.message);
      void loadProducts();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update product status.");
    }
  };

  const handleConfirmDeleteOrDeactivate = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget._count.orderItems > 0) {
        const res = await toggleAdminProductStatus(deleteTarget.id, { isActive: false });
        toast.success(`"${res.product.name}" deactivated safely (past order history preserved).`);
      } else {
        const res = await deleteAdminProduct(deleteTarget.id);
        toast.success(res.message);
      }
      setDeleteTarget(null);
      await loadProducts();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update/delete product.");
    } finally {
      setDeleting(false);
    }
  };

  const livePreviewCategoryName =
    categories.find((c) => c.id === form.categoryId)?.name ?? "Healthy Dish";

  return (
    <div className="bg-oat py-6 sm:py-8">
      <Container size="xl">
        {/* Page Title & Create Button */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-forest/10 pb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-terracotta">
              Menu &amp; Catalogue Operations
            </span>
            <h2 className="mt-1 font-display text-2xl font-bold text-ink">
              Product Administration
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Add dishes, upload Cloudinary photos, manage prices/discounts, portion variants,
              add-ons, ingredients, and daily stock limits.
            </p>
          </div>
          <Button
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openCreateModal}
          >
            Add New Product
          </Button>
        </div>

        {/* Search & Filters */}
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setAppliedSearch(searchInput.trim());
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <div className="w-64 sm:w-72">
                <Input
                  aria-label="Search products"
                  placeholder="Search dish name or ingredient..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  leftAddon={<Search className="h-4 w-4" aria-hidden="true" />}
                />
              </div>
              <Button type="submit" variant="primary" size="sm">
                Search
              </Button>
              {appliedSearch && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchInput("");
                    setAppliedSearch("");
                    setPage(1);
                  }}
                >
                  Clear
                </Button>
              )}
            </form>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-48">
                <Select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  options={[
                    { value: "ALL", label: "All Categories" },
                    ...categories.map((c) => ({ value: c.id, label: c.name })),
                  ]}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="w-36">
                <Select
                  aria-label="Filter by diet type"
                  value={dietFilter}
                  options={[
                    { value: "ALL", label: "All Diets" },
                    { value: "VEG", label: "Veg Only" },
                    { value: "NON_VEG", label: "Non-Veg Only" },
                  ]}
                  onChange={(e) => {
                    setDietFilter(e.target.value as "ALL" | DietType);
                    setPage(1);
                  }}
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void loadProducts()}
              >
                Refresh
              </Button>
            </div>
          </div>

          {/* Status Filter Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "ALL", label: "All Products", count: counts?.total },
                { key: "ACTIVE", label: "Active", count: counts?.active },
                { key: "INACTIVE", label: "Inactive (Hidden)", count: counts?.inactive },
                { key: "UNAVAILABLE", label: "Sold Out Today", count: counts?.unavailable },
              ] as Array<{ key: AdminProductStatusFilter; label: string; count?: number }>
            ).map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-forest text-oat shadow-sm"
                      : "border border-forest/15 bg-white text-ink-muted hover:border-forest hover:text-forest"
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? "bg-oat/20 text-oat" : "bg-oat text-ink"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product List */}
        {loading ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
        ) : error ? (
          <div className="mt-6">
            <ErrorState title="Could not load products" message={error} onRetry={loadProducts} />
          </div>
        ) : products.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="No products found"
              description="Add a healthy dish to your menu or adjust your search/filter selection."
              action={
                <Button variant="primary" onClick={openCreateModal}>
                  Add First Product
                </Button>
              }
            />
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {products.map((product) => {
              const effectivePrice = product.discountedPrice ?? product.basePrice;
              const isMenuOpen = openMenuProductId === product.id;
              return (
                <div
                  key={product.id}
                  className="flex items-start justify-between gap-4 rounded-2xl border border-forest/15 bg-white p-4 shadow-sm sm:items-center"
                >
                  <div className="flex min-w-0 items-start gap-4">
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="h-16 w-20 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <DietBadge dietType={product.dietType} />
                        <h3 className="font-display text-lg font-bold text-ink">{product.name}</h3>
                        <span className="rounded-full bg-oat px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                          {product.category.name}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            product.isActive
                              ? "bg-emerald-100 text-emerald-900"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {product.isActive ? "Active" : "Deactivated"}
                        </span>
                        {!product.isAvailable && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                            Sold Out
                          </span>
                        )}
                      </div>

                      <p className="mt-1 line-clamp-1 text-xs text-ink-muted">
                        {product.description}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
                        <span className="font-bold text-forest">
                          ₹{effectivePrice}
                          {product.discountedPrice !== null && (
                            <span className="ml-1.5 font-normal line-through text-ink-muted">
                              ₹{product.basePrice}
                            </span>
                          )}
                        </span>
                        <span>· {product.variants.length} variant(s)</span>
                        <span>· {product.addons.length} add-on(s)</span>
                        <span className="inline-flex items-center gap-1">
                          <Package className="h-3 w-3 text-forest" aria-hidden="true" />
                          Stock:{" "}
                          {product.dailyStockLimit !== null
                            ? `${product.dailyStockLimit}/day`
                            : "Unlimited"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Row 3-Dots Actions Menu */}
                  <div className="relative shrink-0" data-product-actions-menu>
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpen}
                      aria-label={`Actions for ${product.name}`}
                      onClick={() =>
                        setOpenMenuProductId((prev) => (prev === product.id ? null : product.id))
                      }
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                        isMenuOpen
                          ? "border-forest bg-forest text-oat shadow-sm"
                          : "border-forest/15 bg-white text-ink-muted hover:border-forest hover:bg-oat hover:text-forest"
                      }`}
                    >
                      <MoreVertical className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        aria-label={`Actions for ${product.name}`}
                        className="absolute right-0 top-full z-30 mt-1.5 w-48 origin-top-right overflow-hidden rounded-2xl border border-forest/15 bg-white p-1.5 shadow-xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuProductId(null);
                            openEditModal(product);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-ink transition hover:bg-oat hover:text-forest"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                          <span>Edit Product</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuProductId(null);
                            setPreviewTarget(product);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                        >
                          <Eye className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                          <span>Preview</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuProductId(null);
                            void handleQuickToggle(product, { isAvailable: !product.isAvailable });
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
                          <span>{product.isAvailable ? "Mark Sold Out" : "Mark Available"}</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuProductId(null);
                            void handleQuickToggle(product, { isActive: !product.isActive });
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-ink transition hover:bg-oat hover:text-forest"
                        >
                          {product.isActive ? (
                            <EyeOff className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                          ) : (
                            <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                          )}
                          <span>{product.isActive ? "Deactivate" : "Activate"}</span>
                        </button>

                        <div className="my-1 border-t border-forest/10" />

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuProductId(null);
                            setDeleteTarget(product);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-red-700 transition hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {totalPages > 1 && (
              <Pagination
                className="pt-4"
                currentPage={page}
                totalPages={totalPages}
                totalItems={totalItems}
                pageSize={12}
                onPageChange={setPage}
              />
            )}
          </div>
        )}

        {/* Create / Edit Modal with Live Preview Tab */}
        <Modal
          open={modalOpen}
          onClose={() => !submitting && setModalOpen(false)}
          title={editingProduct ? `Edit Product — ${editingProduct.name}` : "Add New Product"}
          description="Configure menu details, Cloudinary imagery, pricing, portion variants, add-ons, ingredients, and daily limits."
          size="xl"
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="admin-product-form"
                variant="primary"
                loading={submitting}
              >
                {editingProduct ? "Save Product Changes" : "Create Product"}
              </Button>
            </>
          }
        >
          {/* Mode Tabs */}
          <div className="mb-5 flex gap-2 border-b border-forest/10 pb-3">
            <button
              type="button"
              onClick={() => setModalTab("edit")}
              className={`rounded-xl px-4 py-1.5 text-xs font-bold transition ${
                modalTab === "edit"
                  ? "bg-forest text-oat"
                  : "bg-oat text-ink-muted hover:text-forest"
              }`}
            >
              Product Details &amp; Pricing
            </button>
            <button
              type="button"
              onClick={() => setModalTab("preview")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold transition ${
                modalTab === "preview"
                  ? "bg-forest text-oat"
                  : "bg-oat text-ink-muted hover:text-forest"
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Live Preview
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800"
            >
              {formError}
            </div>
          )}

          {modalTab === "preview" ? (
            <AdminProductPreview
              data={{
                name: form.name,
                categoryName: livePreviewCategoryName,
                description: form.description,
                ingredients: form.ingredients,
                dietType: form.dietType,
                imageUrl: form.imageUrl,
                basePrice: Number(form.basePrice) || 0,
                discountedPrice:
                  form.discountedPrice.trim() !== "" ? Number(form.discountedPrice) : null,
                isActive: form.isActive,
                isAvailable: form.isAvailable,
                isTodaysSpecial: form.isTodaysSpecial,
                isBestseller: form.isBestseller,
                dailyStockLimit:
                  form.dailyStockLimit.trim() !== "" ? Number(form.dailyStockLimit) : null,
                prepTimeMins: Number(form.prepTimeMins) || 15,
                preparationNote: form.preparationNote.trim() || null,
                calories: form.calories.trim() !== "" ? Number(form.calories) : null,
                proteinGrams: form.proteinGrams.trim() !== "" ? Number(form.proteinGrams) : null,
                variants: form.variants.map((v) => ({
                  label: v.label || "Portion",
                  price: Number(v.price) || 0,
                  discountedPrice:
                    v.discountedPrice.trim() !== "" ? Number(v.discountedPrice) : null,
                  isDefault: v.isDefault,
                  isAvailable: v.isAvailable,
                })),
                addons: form.addons.map((a) => ({
                  name: a.name || "Add-on",
                  price: Number(a.price) || 0,
                  dietType: a.dietType,
                  isAvailable: a.isAvailable,
                })),
              }}
            />
          ) : (
            <form
              id="admin-product-form"
              onSubmit={(e) => void handleSaveProduct(e)}
              className="max-h-[65vh] space-y-6 overflow-y-auto pr-1"
            >
              {/* Core Fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Product Name"
                  required
                  placeholder="e.g., Smashed Avocado Multigrain Toast"
                  value={form.name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      name: nextName,
                      ...(!slugTouched ? { slug: toSlugPreview(nextName) } : {}),
                    }));
                  }}
                />
                <Input
                  label="URL Slug"
                  required
                  placeholder="avocado-multigrain-toast"
                  value={form.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setForm((prev) => ({ ...prev, slug: e.target.value }));
                  }}
                />
                <Select
                  label="Category"
                  required
                  value={form.categoryId}
                  options={categories.map((c) => ({
                    value: c.id,
                    label: c.isActive ? c.name : `${c.name} (Inactive)`,
                  }))}
                  onChange={(e) => setForm((prev) => ({ ...prev, categoryId: e.target.value }))}
                />

                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Dietary Classification
                  </span>
                  <div className="mt-1.5 flex gap-2">
                    {(["VEG", "NON_VEG"] as DietType[]).map((diet) => (
                      <button
                        key={diet}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, dietType: diet }))}
                        className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          form.dietType === diet
                            ? "border-forest bg-forest/10 text-forest"
                            : "border-forest/15 bg-white text-ink-muted"
                        }`}
                      >
                        <DietBadge dietType={diet} />
                        {diet === "VEG" ? "Vegetarian" : "Non-Vegetarian"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Description & Preparation */}
              <Textarea
                label="Product Description"
                required
                rows={3}
                placeholder="Describe freshness, cooking method, and flavor profile..."
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              />

              {/* Image Upload (Cloudinary) + Manual / Preset */}
              <div className="rounded-2xl border border-forest/15 bg-oat/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-forest">
                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      Product Image (Cloudinary Upload)
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {uploadConfig?.configured
                        ? `Connected to Cloudinary (${uploadConfig.cloudName} · ${uploadConfig.folder})`
                        : "Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET on server to enable direct uploads, or select a preset/URL below."}
                    </p>
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-forest bg-forest px-3.5 py-2 text-xs font-semibold text-oat transition hover:bg-forest-dark">
                    <CloudUpload className="h-4 w-4" aria-hidden="true" />
                    {uploadingImage ? "Uploading..." : "Upload to Cloudinary"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingImage}
                      onChange={(e) => void handleImageFileSelect(e)}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {form.imageUrl && (
                    <img
                      src={form.imageUrl}
                      alt="Current product"
                      className="h-14 w-18 rounded-xl border border-forest/15 object-cover"
                    />
                  )}
                  <div className="min-w-[240px] flex-1">
                    <Input
                      label="Image URL"
                      required
                      value={form.imageUrl}
                      onChange={(e) => setForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PRESET_IMAGES.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, imageUrl: preset.url }))}
                      className="rounded-lg border border-forest/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-muted hover:border-forest hover:text-forest"
                    >
                      Preset: {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pricing, Stock Limits & Nutrition */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <Input
                  label="Selling Price (₹)"
                  type="number"
                  required
                  min={1}
                  value={form.basePrice}
                  onChange={(e) => setForm((prev) => ({ ...prev, basePrice: e.target.value }))}
                />
                <Input
                  label="Discounted Price (₹)"
                  type="number"
                  min={1}
                  placeholder="Optional"
                  value={form.discountedPrice}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, discountedPrice: e.target.value }))
                  }
                />
                <Input
                  label="Daily Stock Limit"
                  type="number"
                  min={1}
                  placeholder="Blank = Unlimited"
                  value={form.dailyStockLimit}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, dailyStockLimit: e.target.value }))
                  }
                />
                <Input
                  label="Prep Time (mins)"
                  type="number"
                  min={1}
                  max={240}
                  value={form.prepTimeMins}
                  onChange={(e) => setForm((prev) => ({ ...prev, prepTimeMins: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="Calories (kcal)"
                  type="number"
                  min={0}
                  placeholder="Optional"
                  value={form.calories}
                  onChange={(e) => setForm((prev) => ({ ...prev, calories: e.target.value }))}
                />
                <Input
                  label="Protein (grams)"
                  type="number"
                  min={0}
                  placeholder="Optional"
                  value={form.proteinGrams}
                  onChange={(e) => setForm((prev) => ({ ...prev, proteinGrams: e.target.value }))}
                />
                <Input
                  label="Preparation Note"
                  placeholder="e.g., Freshly steamed to order"
                  value={form.preparationNote}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, preparationNote: e.target.value }))
                  }
                />
              </div>

              {/* Visibility & Availability Switches */}
              <div className="flex flex-wrap gap-4 rounded-2xl border border-forest/15 bg-oat/30 p-3.5 text-xs font-semibold text-ink">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                    className="h-4 w-4 rounded border-forest/30 text-forest"
                  />
                  Active on Menu
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isAvailable}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, isAvailable: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-forest/30 text-forest"
                  />
                  In Stock / Available Today
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isTodaysSpecial}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, isTodaysSpecial: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-forest/30 text-forest"
                  />
                  Today&apos;s Special
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.isBestseller}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, isBestseller: e.target.checked }))
                    }
                    className="h-4 w-4 rounded border-forest/30 text-forest"
                  />
                  Bestseller Tag
                </label>
              </div>

              {/* Ingredients Chips */}
              <div className="rounded-2xl border border-forest/15 p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Ingredients ({form.ingredients.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  <div className="min-w-[200px] flex-1">
                    <Input
                      aria-label="Add ingredient"
                      placeholder="Add ingredient (e.g., Cold-Pressed Olive Oil)"
                      value={newIngredient}
                      onChange={(e) => setNewIngredient(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddIngredient();
                        }
                      }}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Plus className="h-4 w-4" />}
                    onClick={handleAddIngredient}
                  >
                    Add Ingredient
                  </Button>
                </div>

                {form.ingredients.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {form.ingredients.map((ing) => (
                      <span
                        key={ing}
                        className="inline-flex items-center gap-1.5 rounded-full border border-forest/20 bg-oat px-3 py-1 text-xs font-semibold text-ink"
                      >
                        {ing}
                        <button
                          type="button"
                          aria-label={`Remove ${ing}`}
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              ingredients: prev.ingredients.filter((i) => i !== ing),
                            }))
                          }
                          className="text-ink-muted hover:text-red-700"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Portion Variants Builder */}
              <div className="rounded-2xl border border-forest/15 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-forest" aria-hidden="true" />
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      Portion Variants ({form.variants.length})
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={handleAddVariant}
                  >
                    Add Variant
                  </Button>
                </div>

                {form.variants.map((variant, idx) => (
                  <div
                    key={variant.id ?? `new-var-${idx}`}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-forest/10 bg-oat/40 p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-4">
                      <Input
                        label="Portion Label"
                        placeholder="e.g., 2 pieces / 350g"
                        value={variant.label}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            variants: prev.variants.map((row, i) =>
                              i === idx ? { ...row, label: e.target.value } : row
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        label="Price (₹)"
                        type="number"
                        min={1}
                        value={variant.price}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            variants: prev.variants.map((row, i) =>
                              i === idx ? { ...row, price: e.target.value } : row
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        label="Discount (₹)"
                        type="number"
                        min={1}
                        placeholder="Optional"
                        value={variant.discountedPrice}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            variants: prev.variants.map((row, i) =>
                              i === idx ? { ...row, discountedPrice: e.target.value } : row
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="flex items-center gap-3 pb-2 text-xs font-medium sm:col-span-3">
                      <label className="flex items-center gap-1">
                        <input
                          type="radio"
                          name="defaultVariant"
                          checked={variant.isDefault}
                          onChange={() =>
                            setForm((prev) => ({
                              ...prev,
                              variants: prev.variants.map((row, i) => ({
                                ...row,
                                isDefault: i === idx,
                              })),
                            }))
                          }
                        />
                        Default
                      </label>
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={variant.isAvailable}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              variants: prev.variants.map((row, i) =>
                                i === idx ? { ...row, isAvailable: e.target.checked } : row
                              ),
                            }))
                          }
                        />
                        Avail.
                      </label>
                    </div>
                    <div className="flex justify-end pb-1 sm:col-span-1">
                      <button
                        type="button"
                        aria-label="Remove variant"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            variants: prev.variants.filter((_, i) => i !== idx),
                          }))
                        }
                        className="rounded-lg p-1.5 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add-ons Builder */}
              <div className="rounded-2xl border border-forest/15 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Optional Add-ons ({form.addons.length})
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={handleAddAddon}
                  >
                    Add Add-on
                  </Button>
                </div>

                {form.addons.map((addon, idx) => (
                  <div
                    key={addon.id ?? `new-addon-${idx}`}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-forest/10 bg-oat/40 p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-4">
                      <Input
                        label="Add-on Name"
                        placeholder="e.g., Organic Poached Egg"
                        value={addon.name}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            addons: prev.addons.map((row, i) =>
                              i === idx ? { ...row, name: e.target.value } : row
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        label="Price (₹)"
                        type="number"
                        min={0}
                        value={addon.price}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            addons: prev.addons.map((row, i) =>
                              i === idx ? { ...row, price: e.target.value } : row
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Select
                        label="Diet"
                        value={addon.dietType}
                        options={[
                          { value: "VEG", label: "Veg" },
                          { value: "NON_VEG", label: "Non-Veg" },
                        ]}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            addons: prev.addons.map((row, i) =>
                              i === idx ? { ...row, dietType: e.target.value as DietType } : row
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="flex items-center gap-2 pb-2 text-xs font-medium sm:col-span-2">
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={addon.isAvailable}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              addons: prev.addons.map((row, i) =>
                                i === idx ? { ...row, isAvailable: e.target.checked } : row
                              ),
                            }))
                          }
                        />
                        Available
                      </label>
                    </div>
                    <div className="flex justify-end pb-1 sm:col-span-1">
                      <button
                        type="button"
                        aria-label="Remove add-on"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            addons: prev.addons.filter((_, i) => i !== idx),
                          }))
                        }
                        className="rounded-lg p-1.5 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </form>
          )}
        </Modal>

        {/* Standalone Product Preview Modal */}
        <Modal
          open={Boolean(previewTarget)}
          onClose={() => setPreviewTarget(null)}
          title={previewTarget ? `Storefront Preview — ${previewTarget.name}` : "Product Preview"}
          size="xl"
          footer={
            <Button type="button" variant="outline" onClick={() => setPreviewTarget(null)}>
              Close Preview
            </Button>
          }
        >
          {previewTarget && (
            <AdminProductPreview
              data={{
                name: previewTarget.name,
                categoryName: previewTarget.category.name,
                description: previewTarget.description,
                ingredients: previewTarget.ingredients,
                dietType: previewTarget.dietType,
                imageUrl: previewTarget.imageUrl,
                basePrice: previewTarget.basePrice,
                discountedPrice: previewTarget.discountedPrice,
                isActive: previewTarget.isActive,
                isAvailable: previewTarget.isAvailable,
                isTodaysSpecial: previewTarget.isTodaysSpecial,
                isBestseller: previewTarget.isBestseller,
                dailyStockLimit: previewTarget.dailyStockLimit,
                prepTimeMins: previewTarget.prepTimeMins,
                preparationNote: previewTarget.preparationNote ?? null,
                calories: previewTarget.calories,
                proteinGrams: previewTarget.proteinGrams,
                variants: previewTarget.variants,
                addons: previewTarget.addons,
              }}
            />
          )}
        </Modal>

        {/* Safe Delete or Deactivate Confirm Dialog */}
        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onClose={() => !deleting && setDeleteTarget(null)}
          onConfirm={() => void handleConfirmDeleteOrDeactivate()}
          tone="danger"
          loading={deleting}
          title={
            deleteTarget && deleteTarget._count.orderItems > 0
              ? `Deactivate "${deleteTarget.name}" Instead?`
              : `Delete "${deleteTarget?.name ?? "Product"}"?`
          }
          description={
            deleteTarget && deleteTarget._count.orderItems > 0
              ? `"${deleteTarget.name}" is referenced by ${deleteTarget._count.orderItems} customer order item(s), so permanent deletion is blocked to protect order history. Confirming will safely deactivate and hide it from the storefront.`
              : `This will permanently remove "${deleteTarget?.name ?? "this product"}" along with its variants and add-ons.`
          }
          confirmLabel={
            deleteTarget && deleteTarget._count.orderItems > 0
              ? "Deactivate Product"
              : "Delete Permanently"
          }
        />
      </Container>
    </div>
  );
}
