export type InventoryUnit = "GRAMS" | "KILOGRAMS" | "MILLILITERS" | "LITERS" | "PIECES";

export type StockMovementType = "ADDITION" | "CONSUMPTION" | "ADJUSTMENT" | "WASTAGE";

export interface InventoryIngredient {
  id: string;
  name: string;
  slug: string;
  category: string;
  unit: InventoryUnit;
  currentStock: number;
  minThreshold: number;
  costPerUnit: number | null;
  supplierName: string | null;
  isActive: boolean;
  isLowStock: boolean;
  isOutOfStock: boolean;
  movementCount: number;
  recipeUsageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryListResponse {
  items: InventoryIngredient[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
  counts: {
    total: number;
    active: number;
    lowStock: number;
    outOfStock: number;
  };
  categories: string[];
  lowStockAlerts: InventoryIngredient[];
}

export interface StockMovementRecord {
  id: string;
  ingredientId: string;
  type: StockMovementType;
  quantityDelta: number;
  balanceAfter: number;
  unitCost: number | null;
  totalCost: number | null;
  supplierName: string | null;
  orderId: string | null;
  reason: string | null;
  performedById: string | null;
  createdAt: string;
  ingredient: {
    id: string;
    name: string;
    unit: InventoryUnit;
    category: string;
  };
}

export interface StockMovementsResponse {
  items: StockMovementRecord[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface PurchaseHistoryResponse extends StockMovementsResponse {
  summary: {
    totalPurchases: number;
    totalPurchaseSpend: number;
  };
}

export interface CreateIngredientPayload {
  name: string;
  category: string;
  unit: InventoryUnit;
  initialStock: number;
  minThreshold: number;
  costPerUnit: number | null;
  supplierName: string | null;
  isActive: boolean;
  initialNote?: string;
}

export interface UpdateIngredientPayload {
  name?: string;
  category?: string;
  unit?: InventoryUnit;
  minThreshold?: number;
  costPerUnit?: number | null;
  supplierName?: string | null;
  isActive?: boolean;
}

export interface RecordMovementPayload {
  type: StockMovementType;
  quantity: number;
  unitCost?: number | null;
  totalCost?: number | null;
  supplierName?: string | null;
  reason?: string;
}

export const INVENTORY_UNIT_LABEL: Record<InventoryUnit, string> = {
  GRAMS: "g",
  KILOGRAMS: "kg",
  MILLILITERS: "ml",
  LITERS: "L",
  PIECES: "pcs",
};
