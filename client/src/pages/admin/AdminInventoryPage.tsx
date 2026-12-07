import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Boxes,
  Edit3,
  History,
  IndianRupee,
  MinusCircle,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import AdminHeader from "../../components/AdminHeader";
import {
  Button,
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
  createAdminIngredient,
  fetchAdminInventory,
  fetchInventoryMovements,
  fetchInventoryPurchases,
  recordAdminStockMovement,
  updateAdminIngredient,
} from "../../lib/adminInventoryApi";
import { formatOrderDateTime } from "../../lib/orderDisplay";
import {
  INVENTORY_UNIT_LABEL,
  type InventoryIngredient,
  type InventoryUnit,
  type StockMovementRecord,
  type StockMovementType,
} from "../../types/adminInventory";

type ActiveTab = "stock" | "movements" | "purchases";

const UNIT_OPTIONS: Array<{ value: InventoryUnit; label: string }> = [
  { value: "GRAMS", label: "Grams (g)" },
  { value: "KILOGRAMS", label: "Kilograms (kg)" },
  { value: "MILLILITERS", label: "Milliliters (ml)" },
  { value: "LITERS", label: "Liters (L)" },
  { value: "PIECES", label: "Pieces (pcs)" },
];

const MOVEMENT_BADGE: Record<StockMovementType, { label: string; className: string }> = {
  ADDITION: { label: "Stock Addition", className: "bg-emerald-100 text-emerald-900" },
  CONSUMPTION: { label: "Kitchen Consumption", className: "bg-blue-100 text-blue-900" },
  ADJUSTMENT: { label: "Manual Adjustment", className: "bg-slate-200 text-slate-900" },
  WASTAGE: { label: "Wastage", className: "bg-red-100 text-red-900" },
};

const SUGGESTED_CATEGORIES = [
  "Produce",
  "Grains & Flours",
  "Dairy & Protein",
  "Pantry & Spreads",
  "Snacks & Seeds",
  "Bakery",
  "Pantry",
];

export default function AdminInventoryPage() {
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<ActiveTab>("stock");

  // Stock List State
  const [ingredients, setIngredients] = useState<InventoryIngredient[]>([]);
  const [lowStockAlerts, setLowStockAlerts] = useState<InventoryIngredient[]>([]);
  const [counts, setCounts] = useState<{
    total: number;
    active: number;
    lowStock: number;
    outOfStock: number;
  } | null>(null);
  const [categories, setCategories] = useState<string[]>([]);

  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ACTIVE");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [stockPage, setStockPage] = useState(1);
  const [stockTotalItems, setStockTotalItems] = useState(0);
  const [stockTotalPages, setStockTotalPages] = useState(1);
  const [loadingStock, setLoadingStock] = useState(true);
  const [stockError, setStockError] = useState<string | null>(null);

  // Movement History State
  const [movements, setMovements] = useState<StockMovementRecord[]>([]);
  const [movementTypeFilter, setMovementTypeFilter] = useState<"ALL" | StockMovementType>("ALL");
  const [movementIngredientFilter, setMovementIngredientFilter] = useState("ALL");
  const [movementPage, setMovementPage] = useState(1);
  const [movementTotalItems, setMovementTotalItems] = useState(0);
  const [movementTotalPages, setMovementTotalPages] = useState(1);
  const [loadingMovements, setLoadingMovements] = useState(false);

  // Purchase History State
  const [purchases, setPurchases] = useState<StockMovementRecord[]>([]);
  const [purchaseIngredientFilter, setPurchaseIngredientFilter] = useState("ALL");
  const [purchasePage, setPurchasePage] = useState(1);
  const [purchaseTotalItems, setPurchaseTotalItems] = useState(0);
  const [purchaseTotalPages, setPurchaseTotalPages] = useState(1);
  const [purchaseSpend, setPurchaseSpend] = useState(0);
  const [loadingPurchases, setLoadingPurchases] = useState(false);

  // Add / Edit Ingredient Modal
  const [ingModalOpen, setIngModalOpen] = useState(false);
  const [editingIng, setEditingIng] = useState<InventoryIngredient | null>(null);
  const [ingForm, setIngForm] = useState({
    name: "",
    category: "Produce",
    unit: "GRAMS" as InventoryUnit,
    initialStock: "0",
    minThreshold: "5",
    costPerUnit: "",
    supplierName: "",
    isActive: true,
    initialNote: "",
  });
  const [savingIng, setSavingIng] = useState(false);
  const [ingError, setIngError] = useState<string | null>(null);

  // Stock Movement Modal
  const [moveTarget, setMoveTarget] = useState<InventoryIngredient | null>(null);
  const [moveType, setMoveType] = useState<StockMovementType>("ADDITION");
  const [moveQty, setMoveQty] = useState("");
  const [moveDirection, setMoveDirection] = useState<"INCREASE" | "DECREASE">("INCREASE");
  const [moveUnitCost, setMoveUnitCost] = useState("");
  const [moveTotalCost, setMoveTotalCost] = useState("");
  const [moveSupplier, setMoveSupplier] = useState("");
  const [moveReason, setMoveReason] = useState("");
  const [savingMove, setSavingMove] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  const loadInventory = useCallback(async () => {
    setLoadingStock(true);
    setStockError(null);
    try {
      const res = await fetchAdminInventory({
        page: stockPage,
        limit: 15,
        search: appliedSearch,
        category: categoryFilter,
        status: statusFilter,
        lowStockOnly,
      });
      setIngredients(res.items);
      setLowStockAlerts(res.lowStockAlerts);
      setCounts(res.counts);
      setCategories(res.categories);
      setStockTotalItems(res.pagination.totalItems);
      setStockTotalPages(res.pagination.totalPages);
    } catch (err: unknown) {
      setStockError(err instanceof Error ? err.message : "Could not load inventory.");
    } finally {
      setLoadingStock(false);
    }
  }, [appliedSearch, categoryFilter, lowStockOnly, statusFilter, stockPage]);

  const loadMovements = useCallback(async () => {
    setLoadingMovements(true);
    try {
      const res = await fetchInventoryMovements({
        page: movementPage,
        limit: 15,
        ingredientId: movementIngredientFilter,
        type: movementTypeFilter,
      });
      setMovements(res.items);
      setMovementTotalItems(res.pagination.totalItems);
      setMovementTotalPages(res.pagination.totalPages);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not load movement history.");
    } finally {
      setLoadingMovements(false);
    }
  }, [movementIngredientFilter, movementPage, movementTypeFilter, toast]);

  const loadPurchases = useCallback(async () => {
    setLoadingPurchases(true);
    try {
      const res = await fetchInventoryPurchases({
        page: purchasePage,
        limit: 15,
        ingredientId: purchaseIngredientFilter,
      });
      setPurchases(res.items);
      setPurchaseTotalItems(res.pagination.totalItems);
      setPurchaseTotalPages(res.pagination.totalPages);
      setPurchaseSpend(res.summary.totalPurchaseSpend);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not load purchase history.");
    } finally {
      setLoadingPurchases(false);
    }
  }, [purchaseIngredientFilter, purchasePage, toast]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  useEffect(() => {
    if (activeTab === "movements") {
      void loadMovements();
    } else if (activeTab === "purchases") {
      void loadPurchases();
    }
  }, [activeTab, loadMovements, loadPurchases]);

  const openCreateIngredient = () => {
    setEditingIng(null);
    setIngForm({
      name: "",
      category: "Produce",
      unit: "GRAMS",
      initialStock: "0",
      minThreshold: "5",
      costPerUnit: "",
      supplierName: "",
      isActive: true,
      initialNote: "",
    });
    setIngError(null);
    setIngModalOpen(true);
  };

  const openEditIngredient = (ing: InventoryIngredient) => {
    setEditingIng(ing);
    setIngForm({
      name: ing.name,
      category: ing.category,
      unit: ing.unit,
      initialStock: String(ing.currentStock),
      minThreshold: String(ing.minThreshold),
      costPerUnit: ing.costPerUnit !== null ? String(ing.costPerUnit) : "",
      supplierName: ing.supplierName ?? "",
      isActive: ing.isActive,
      initialNote: "",
    });
    setIngError(null);
    setIngModalOpen(true);
  };

  const openMovementModal = (ing: InventoryIngredient, type: StockMovementType) => {
    setMoveTarget(ing);
    setMoveType(type);
    setMoveQty("");
    setMoveDirection("INCREASE");
    setMoveUnitCost(ing.costPerUnit !== null ? String(ing.costPerUnit) : "");
    setMoveTotalCost("");
    setMoveSupplier(ing.supplierName ?? "");
    setMoveReason("");
    setMoveError(null);
  };

  const handleSaveIngredient = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIngError(null);

    if (ingForm.name.trim().length < 2) {
      setIngError("Ingredient name must be at least 2 characters.");
      return;
    }

    const minNum = Number(ingForm.minThreshold);
    if (!Number.isFinite(minNum) || minNum < 0) {
      setIngError("Minimum threshold must be 0 or greater.");
      return;
    }

    const costNum = ingForm.costPerUnit.trim() !== "" ? Number(ingForm.costPerUnit) : null;
    if (costNum !== null && (!Number.isInteger(costNum) || costNum < 0)) {
      setIngError("Cost per unit must be a non-negative integer (INR).");
      return;
    }

    setSavingIng(true);
    try {
      if (editingIng) {
        const res = await updateAdminIngredient(editingIng.id, {
          name: ingForm.name.trim(),
          category: ingForm.category.trim() || "Pantry",
          unit: ingForm.unit,
          minThreshold: minNum,
          costPerUnit: costNum,
          supplierName: ingForm.supplierName.trim() || null,
          isActive: ingForm.isActive,
        });
        toast.success(res.message);
      } else {
        const initStock = Number(ingForm.initialStock || 0);
        if (!Number.isFinite(initStock) || initStock < 0) {
          setIngError("Initial stock cannot be negative.");
          setSavingIng(false);
          return;
        }
        const res = await createAdminIngredient({
          name: ingForm.name.trim(),
          category: ingForm.category.trim() || "Pantry",
          unit: ingForm.unit,
          initialStock: initStock,
          minThreshold: minNum,
          costPerUnit: costNum,
          supplierName: ingForm.supplierName.trim() || null,
          isActive: ingForm.isActive,
          initialNote: ingForm.initialNote.trim() || undefined,
        });
        toast.success(res.message);
      }

      setIngModalOpen(false);
      await loadInventory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not save ingredient.";
      setIngError(msg);
      toast.error(msg);
    } finally {
      setSavingIng(false);
    }
  };

  const handleRecordMovement = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!moveTarget) return;
    setMoveError(null);

    const rawQty = Number(moveQty);
    if (!Number.isFinite(rawQty) || rawQty <= 0) {
      setMoveError("Enter a positive quantity greater than zero.");
      return;
    }

    if ((moveType === "WASTAGE" || moveType === "ADJUSTMENT") && moveReason.trim().length < 2) {
      setMoveError("Provide a short reason for wastage or stock adjustment.");
      return;
    }

    const signedQuantity =
      moveType === "ADJUSTMENT" && moveDirection === "DECREASE" ? -rawQty : rawQty;

    const unitCostNum = moveUnitCost.trim() !== "" ? Number(moveUnitCost) : null;
    const totalCostNum = moveTotalCost.trim() !== "" ? Number(moveTotalCost) : null;

    setSavingMove(true);
    try {
      const res = await recordAdminStockMovement(moveTarget.id, {
        type: moveType,
        quantity: signedQuantity,
        unitCost: moveType === "ADDITION" ? unitCostNum : undefined,
        totalCost: moveType === "ADDITION" ? totalCostNum : undefined,
        supplierName: moveType === "ADDITION" ? moveSupplier.trim() || null : undefined,
        reason: moveReason.trim() || undefined,
      });
      toast.success(res.message);
      setMoveTarget(null);
      await loadInventory();
      if (activeTab === "movements") void loadMovements();
      if (activeTab === "purchases") void loadPurchases();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not record stock movement.";
      setMoveError(msg);
      toast.error(msg);
    } finally {
      setSavingMove(false);
    }
  };

  const handleRefreshAll = () => {
    void loadInventory();
    if (activeTab === "movements") void loadMovements();
    if (activeTab === "purchases") void loadPurchases();
  };

  return (
    <div className="bg-oat py-10 sm:py-14">
      <Container size="xl">
        <AdminHeader />

        {/* Title & Summary Bar */}
        <div className="mt-8 flex flex-wrap items-end justify-between gap-4 border-b border-forest/10 pb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-terracotta">
              Cloud Kitchen Pantry &amp; Recipe Stock
            </span>
            <h2 className="mt-1 font-display text-2xl font-bold text-ink">Inventory Management</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Manage ingredients, thresholds, purchases, consumption, adjustments, wastage, and
              recipe-ready quantities.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={handleRefreshAll}
            >
              Refresh
            </Button>
            <Button
              type="button"
              variant="primary"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreateIngredient}
            >
              Add Ingredient
            </Button>
          </div>
        </div>

        {/* Low-Stock Alert Banner */}
        {!loadingStock && lowStockAlerts.length > 0 && (
          <section
            aria-label="Low stock alerts"
            className="mt-6 rounded-3xl border border-amber-300 bg-amber-50 p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-amber-950">
                    Low-Stock Alerts ({lowStockAlerts.length})
                  </h3>
                  <p className="text-xs text-amber-900">
                    These active ingredients are at or below their configured minimum thresholds:
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveTab("stock");
                  setLowStockOnly((prev) => !prev);
                  setStockPage(1);
                }}
              >
                {lowStockOnly ? "Show All Stock" : "Filter Low-Stock Items"}
              </Button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {lowStockAlerts.map((item) => {
                const u = INVENTORY_UNIT_LABEL[item.unit];
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-2 rounded-2xl border border-amber-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <span className="font-bold text-ink">{item.name}</span>
                    <span
                      className={`font-semibold ${item.isOutOfStock ? "text-red-700" : "text-amber-800"}`}
                    >
                      {item.currentStock} / {item.minThreshold} {u}
                    </span>
                    <button
                      type="button"
                      onClick={() => openMovementModal(item, "ADDITION")}
                      className="rounded-lg bg-forest px-2 py-0.5 text-[11px] font-bold text-oat hover:bg-forest-dark"
                    >
                      + Restock
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* KPI Counters */}
        {counts && (
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Total Ingredients
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-ink">{counts.total}</p>
            </div>
            <div className="rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Active Stocked
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-forest">{counts.active}</p>
            </div>
            <div className="rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Low-Stock Alerts
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-700">
                {counts.lowStock}
              </p>
            </div>
            <div className="rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Out of Stock
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-red-700">
                {counts.outOfStock}
              </p>
            </div>
          </div>
        )}

        {/* Section Tabs */}
        <div className="mt-6 flex flex-wrap gap-2.5 border-b border-forest/10 pb-4">
          <button
            type="button"
            onClick={() => setActiveTab("stock")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === "stock"
                ? "bg-forest text-oat shadow-sm"
                : "border border-forest/15 bg-white text-ink-muted hover:border-forest hover:text-forest"
            }`}
          >
            <Boxes className="h-4 w-4" aria-hidden="true" />
            Ingredients &amp; Stock
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("movements")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === "movements"
                ? "bg-forest text-oat shadow-sm"
                : "border border-forest/15 bg-white text-ink-muted hover:border-forest hover:text-forest"
            }`}
          >
            <History className="h-4 w-4" aria-hidden="true" />
            Movement History
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("purchases")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === "purchases"
                ? "bg-forest text-oat shadow-sm"
                : "border border-forest/15 bg-white text-ink-muted hover:border-forest hover:text-forest"
            }`}
          >
            <Receipt className="h-4 w-4" aria-hidden="true" />
            Purchase History
          </button>
        </div>

        {/* TAB 1: INGREDIENTS & STOCK LEVELS */}
        {activeTab === "stock" && (
          <div className="mt-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setStockPage(1);
                  setAppliedSearch(searchInput.trim());
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <div className="w-64 sm:w-72">
                  <Input
                    aria-label="Search ingredients"
                    placeholder="Search ingredient, supplier..."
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
                      setStockPage(1);
                    }}
                  >
                    Clear
                  </Button>
                )}
              </form>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-44">
                  <Select
                    aria-label="Filter by ingredient category"
                    value={categoryFilter}
                    options={[
                      { value: "ALL", label: "All Categories" },
                      ...categories.map((c) => ({ value: c, label: c })),
                    ]}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setStockPage(1);
                    }}
                  />
                </div>
                <div className="w-36">
                  <Select
                    aria-label="Filter by active status"
                    value={statusFilter}
                    options={[
                      { value: "ACTIVE", label: "Active Only" },
                      { value: "ALL", label: "All Status" },
                      { value: "INACTIVE", label: "Inactive" },
                    ]}
                    onChange={(e) => {
                      setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE");
                      setStockPage(1);
                    }}
                  />
                </div>
                <label className="inline-flex items-center gap-2 rounded-xl border border-forest/15 bg-white px-3 py-2 text-xs font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={lowStockOnly}
                    onChange={(e) => {
                      setLowStockOnly(e.target.checked);
                      setStockPage(1);
                    }}
                    className="h-4 w-4 rounded border-forest/30 text-forest"
                  />
                  Low Stock Only
                </label>
              </div>
            </div>

            {loadingStock ? (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full rounded-2xl" />
                <Skeleton className="h-20 w-full rounded-2xl" />
              </div>
            ) : stockError ? (
              <ErrorState
                title="Could not load ingredients"
                message={stockError}
                onRetry={loadInventory}
              />
            ) : ingredients.length === 0 ? (
              <EmptyState
                title="No matching ingredients"
                description="Add an ingredient or adjust your search and filter selection."
                action={
                  <Button variant="primary" onClick={openCreateIngredient}>
                    Add First Ingredient
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {ingredients.map((ing) => {
                  const u = INVENTORY_UNIT_LABEL[ing.unit];
                  return (
                    <div
                      key={ing.id}
                      className="flex flex-col justify-between gap-4 rounded-2xl border border-forest/15 bg-white p-4 shadow-sm lg:flex-row lg:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-lg font-bold text-ink">{ing.name}</h3>
                          <span className="rounded-full bg-oat px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                            {ing.category}
                          </span>
                          {ing.isOutOfStock ? (
                            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
                              Out of Stock
                            </span>
                          ) : ing.isLowStock ? (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                              Low Stock
                            </span>
                          ) : ing.isActive ? (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                              Stocked
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                              Inactive
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
                          <span>
                            Available:{" "}
                            <strong className="text-sm text-ink">
                              {ing.currentStock} {u}
                            </strong>
                          </span>
                          <span>
                            Min Threshold:{" "}
                            <strong className="text-ink">
                              {ing.minThreshold} {u}
                            </strong>
                          </span>
                          {ing.costPerUnit !== null && (
                            <span>
                              Unit Cost:{" "}
                              <strong className="text-ink">
                                ₹{ing.costPerUnit}/{u}
                              </strong>
                            </span>
                          )}
                          {ing.supplierName && <span>Supplier: {ing.supplierName}</span>}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          leftIcon={<ArrowUpCircle className="h-3.5 w-3.5" />}
                          onClick={() => openMovementModal(ing, "ADDITION")}
                        >
                          Add Stock
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          leftIcon={<MinusCircle className="h-3.5 w-3.5" />}
                          onClick={() => openMovementModal(ing, "CONSUMPTION")}
                        >
                          Consume
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          leftIcon={<Trash2 className="h-3.5 w-3.5 text-red-700" />}
                          onClick={() => openMovementModal(ing, "WASTAGE")}
                        >
                          Wastage
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                          onClick={() => openMovementModal(ing, "ADJUSTMENT")}
                        >
                          Adjust
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                          onClick={() => openEditIngredient(ing)}
                        >
                          Edit
                        </Button>
                      </div>
                    </div>
                  );
                })}

                {stockTotalPages > 1 && (
                  <Pagination
                    className="pt-4"
                    currentPage={stockPage}
                    totalPages={stockTotalPages}
                    totalItems={stockTotalItems}
                    pageSize={15}
                    onPageChange={setStockPage}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: INVENTORY MOVEMENT HISTORY */}
        {activeTab === "movements" && (
          <div className="mt-6 space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-52">
                <Select
                  label="Movement Type"
                  value={movementTypeFilter}
                  options={[
                    { value: "ALL", label: "All Movements" },
                    { value: "ADDITION", label: "Stock Additions" },
                    { value: "CONSUMPTION", label: "Consumption" },
                    { value: "ADJUSTMENT", label: "Adjustments" },
                    { value: "WASTAGE", label: "Wastage" },
                  ]}
                  onChange={(e) => {
                    setMovementTypeFilter(e.target.value as "ALL" | StockMovementType);
                    setMovementPage(1);
                  }}
                />
              </div>

              <div className="w-56">
                <Select
                  label="Ingredient"
                  value={movementIngredientFilter}
                  options={[
                    { value: "ALL", label: "All Ingredients" },
                    ...ingredients.map((i) => ({ value: i.id, label: i.name })),
                  ]}
                  onChange={(e) => {
                    setMovementIngredientFilter(e.target.value);
                    setMovementPage(1);
                  }}
                />
              </div>
            </div>

            {loadingMovements ? (
              <Skeleton className="h-64 w-full rounded-3xl" />
            ) : movements.length === 0 ? (
              <EmptyState
                title="No stock movements recorded"
                description="Stock additions, consumptions, adjustments, and wastage appear here."
              />
            ) : (
              <div className="space-y-2.5">
                {movements.map((mv) => {
                  const badge = MOVEMENT_BADGE[mv.type];
                  const u = INVENTORY_UNIT_LABEL[mv.ingredient.unit];
                  const isPositive = mv.quantityDelta > 0;
                  return (
                    <div
                      key={mv.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-forest/15 bg-white p-4 text-xs shadow-sm"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-base font-bold text-ink">
                            {mv.ingredient.name}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-ink-muted">
                            {formatOrderDateTime(mv.createdAt)}
                          </span>
                        </div>
                        <p className="text-ink-muted">
                          {mv.reason || "Kitchen stock update"}
                          {mv.supplierName ? ` · Supplier: ${mv.supplierName}` : ""}
                        </p>
                      </div>

                      <div className="text-right">
                        <p
                          className={`font-display text-lg font-bold ${
                            isPositive ? "text-emerald-700" : "text-red-700"
                          }`}
                        >
                          {isPositive ? "+" : ""}
                          {mv.quantityDelta} {u}
                        </p>
                        <p className="text-ink-muted">
                          Balance after:{" "}
                          <strong className="text-ink">
                            {mv.balanceAfter} {u}
                          </strong>
                        </p>
                      </div>
                    </div>
                  );
                })}

                {movementTotalPages > 1 && (
                  <Pagination
                    className="pt-4"
                    currentPage={movementPage}
                    totalPages={movementTotalPages}
                    totalItems={movementTotalItems}
                    pageSize={15}
                    onPageChange={setMovementPage}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PURCHASE HISTORY */}
        {activeTab === "purchases" && (
          <div className="mt-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-forest/15 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                  <IndianRupee className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Recorded Purchase Spend
                  </p>
                  <p className="font-display text-2xl font-bold text-forest">
                    ₹{purchaseSpend.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>

              <div className="w-56">
                <Select
                  label="Filter by Ingredient"
                  value={purchaseIngredientFilter}
                  options={[
                    { value: "ALL", label: "All Ingredients" },
                    ...ingredients.map((i) => ({ value: i.id, label: i.name })),
                  ]}
                  onChange={(e) => {
                    setPurchaseIngredientFilter(e.target.value);
                    setPurchasePage(1);
                  }}
                />
              </div>
            </div>

            {loadingPurchases ? (
              <Skeleton className="h-64 w-full rounded-3xl" />
            ) : purchases.length === 0 ? (
              <EmptyState
                title="No purchase history yet"
                description="Adding stock to ingredients records purchase supplier and cost details here."
              />
            ) : (
              <div className="space-y-2.5">
                {purchases.map((p) => {
                  const u = INVENTORY_UNIT_LABEL[p.ingredient.unit];
                  return (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-forest/15 bg-white p-4 text-xs shadow-sm"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-base font-bold text-ink">
                            {p.ingredient.name}
                          </span>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-900">
                            +{p.quantityDelta} {u}
                          </span>
                          <span className="text-ink-muted">{formatOrderDateTime(p.createdAt)}</span>
                        </div>
                        <p className="text-ink-muted">
                          Supplier:{" "}
                          <strong className="text-ink">{p.supplierName || "Unspecified"}</strong>
                          {p.reason ? ` · ${p.reason}` : ""}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-display text-lg font-bold text-ink">
                          {p.totalCost !== null ? `₹${p.totalCost.toLocaleString("en-IN")}` : "—"}
                        </p>
                        {p.unitCost !== null && (
                          <p className="text-ink-muted">
                            ₹{p.unitCost} / {u}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}

                {purchaseTotalPages > 1 && (
                  <Pagination
                    className="pt-4"
                    currentPage={purchasePage}
                    totalPages={purchaseTotalPages}
                    totalItems={purchaseTotalItems}
                    pageSize={15}
                    onPageChange={setPurchasePage}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* Add / Edit Ingredient Modal */}
        <Modal
          open={ingModalOpen}
          onClose={() => !savingIng && setIngModalOpen(false)}
          title={editingIng ? `Edit Ingredient — ${editingIng.name}` : "Add New Ingredient"}
          description="Configure ingredient unit, minimum stock threshold, supplier, and pricing."
          size="md"
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                disabled={savingIng}
                onClick={() => setIngModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" form="ingredient-form" variant="primary" loading={savingIng}>
                {editingIng ? "Save Changes" : "Create Ingredient"}
              </Button>
            </>
          }
        >
          {ingError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800"
            >
              {ingError}
            </div>
          )}

          <form
            id="ingredient-form"
            onSubmit={(e) => void handleSaveIngredient(e)}
            className="space-y-4"
          >
            <Input
              label="Ingredient Name"
              required
              placeholder="e.g., Avocado, Wheat Flour, Paneer"
              value={ingForm.name}
              onChange={(e) => setIngForm((prev) => ({ ...prev, name: e.target.value }))}
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Category"
                value={ingForm.category}
                options={Array.from(new Set([...SUGGESTED_CATEGORIES, ...categories])).map((c) => ({
                  value: c,
                  label: c,
                }))}
                onChange={(e) => setIngForm((prev) => ({ ...prev, category: e.target.value }))}
              />

              <Select
                label="Measurement Unit"
                value={ingForm.unit}
                options={UNIT_OPTIONS}
                onChange={(e) =>
                  setIngForm((prev) => ({ ...prev, unit: e.target.value as InventoryUnit }))
                }
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {!editingIng && (
                <Input
                  label="Initial Stock"
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={ingForm.initialStock}
                  onChange={(e) =>
                    setIngForm((prev) => ({ ...prev, initialStock: e.target.value }))
                  }
                />
              )}
              <Input
                label="Min Threshold Alert"
                type="number"
                step="0.01"
                min={0}
                required
                value={ingForm.minThreshold}
                onChange={(e) => setIngForm((prev) => ({ ...prev, minThreshold: e.target.value }))}
              />
              <Input
                label="Cost / Unit (₹)"
                type="number"
                min={0}
                placeholder="Optional"
                value={ingForm.costPerUnit}
                onChange={(e) => setIngForm((prev) => ({ ...prev, costPerUnit: e.target.value }))}
              />
            </div>

            <Input
              label="Preferred Supplier (optional)"
              placeholder="e.g., FreshRoots Organic Produce"
              value={ingForm.supplierName}
              onChange={(e) => setIngForm((prev) => ({ ...prev, supplierName: e.target.value }))}
            />

            {!editingIng && (
              <Input
                label="Initial Restock Note (optional)"
                placeholder="e.g., Opening morning batch"
                value={ingForm.initialNote}
                onChange={(e) => setIngForm((prev) => ({ ...prev, initialNote: e.target.value }))}
              />
            )}

            <label className="flex items-center gap-2 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={ingForm.isActive}
                onChange={(e) => setIngForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                className="h-4 w-4 rounded border-forest/30 text-forest"
              />
              Active Ingredient (Monitored for Low-Stock Alerts)
            </label>
          </form>
        </Modal>

        {/* Record Stock Movement Modal */}
        <Modal
          open={Boolean(moveTarget)}
          onClose={() => !savingMove && setMoveTarget(null)}
          title={
            moveTarget
              ? `${
                  moveType === "ADDITION"
                    ? "Add Stock / Purchase"
                    : moveType === "CONSUMPTION"
                      ? "Record Kitchen Consumption"
                      : moveType === "WASTAGE"
                        ? "Record Wastage"
                        : "Manual Stock Adjustment"
                } — ${moveTarget.name}`
              : "Stock Movement"
          }
          description={
            moveTarget
              ? `Current balance: ${moveTarget.currentStock} ${INVENTORY_UNIT_LABEL[moveTarget.unit]}`
              : undefined
          }
          size="sm"
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                disabled={savingMove}
                onClick={() => setMoveTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="stock-movement-form"
                variant={moveType === "WASTAGE" ? "danger" : "primary"}
                loading={savingMove}
                leftIcon={
                  moveType === "CONSUMPTION" ? (
                    <ArrowDownCircle className="h-4 w-4" />
                  ) : (
                    <ArrowUpCircle className="h-4 w-4" />
                  )
                }
              >
                Record Movement
              </Button>
            </>
          }
        >
          {moveError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800"
            >
              {moveError}
            </div>
          )}

          <form
            id="stock-movement-form"
            onSubmit={(e) => void handleRecordMovement(e)}
            className="space-y-4"
          >
            {moveType === "ADJUSTMENT" && (
              <Select
                label="Adjustment Direction"
                value={moveDirection}
                options={[
                  { value: "INCREASE", label: "Increase Stock (+)" },
                  { value: "DECREASE", label: "Decrease Stock (-)" },
                ]}
                onChange={(e) => setMoveDirection(e.target.value as "INCREASE" | "DECREASE")}
              />
            )}

            <Input
              label={`Quantity (${moveTarget ? INVENTORY_UNIT_LABEL[moveTarget.unit] : ""})`}
              type="number"
              step="0.01"
              min={0.01}
              required
              placeholder="Enter quantity..."
              value={moveQty}
              onChange={(e) => setMoveQty(e.target.value)}
            />

            {moveType === "ADDITION" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Unit Cost (₹)"
                    type="number"
                    min={0}
                    placeholder="Optional"
                    value={moveUnitCost}
                    onChange={(e) => setMoveUnitCost(e.target.value)}
                  />
                  <Input
                    label="Total Bill (₹)"
                    type="number"
                    min={0}
                    placeholder="Auto if unit cost set"
                    value={moveTotalCost}
                    onChange={(e) => setMoveTotalCost(e.target.value)}
                  />
                </div>
                <Input
                  label="Supplier / Vendor"
                  placeholder="Vendor name"
                  value={moveSupplier}
                  onChange={(e) => setMoveSupplier(e.target.value)}
                />
              </>
            )}

            <div>
              <label
                htmlFor="movement-reason"
                className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                Reason / Audit Note{" "}
                {moveType === "WASTAGE" || moveType === "ADJUSTMENT" ? "(Required)" : "(Optional)"}
              </label>
              <Textarea
                id="movement-reason"
                rows={2}
                className="mt-1.5"
                placeholder={
                  moveType === "WASTAGE"
                    ? "e.g., Overripe batch discarded"
                    : moveType === "CONSUMPTION"
                      ? "e.g., Morning breakfast prep batch"
                      : "e.g., Fresh market restock / Physical audit count"
                }
                value={moveReason}
                onChange={(e) => setMoveReason(e.target.value)}
              />
            </div>
          </form>
        </Modal>
      </Container>
    </div>
  );
}
