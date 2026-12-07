import { InventoryUnit, Prisma, StockMovementType } from "@prisma/client";
import { AppError } from "../middleware/errorHandler.js";

export function roundStockQty(value: number): number {
  return Math.round(value * 100) / 100;
}

export function slugifyIngredientName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getUnitShortLabel(unit: InventoryUnit): string {
  switch (unit) {
    case InventoryUnit.GRAMS:
      return "g";
    case InventoryUnit.KILOGRAMS:
      return "kg";
    case InventoryUnit.MILLILITERS:
      return "ml";
    case InventoryUnit.LITERS:
      return "L";
    case InventoryUnit.PIECES:
      return "pcs";
  }
}

export function computeIngredientStockFlags(ingredient: {
  isActive: boolean;
  currentStock: number;
  minThreshold: number;
}) {
  const isOutOfStock = ingredient.isActive && ingredient.currentStock <= 0;
  const isLowStock = ingredient.isActive && ingredient.currentStock <= ingredient.minThreshold;
  return { isOutOfStock, isLowStock };
}

export interface ApplyStockMovementInput {
  ingredientId: string;
  type: StockMovementType;
  /** Signed delta for ADJUSTMENT; positive quantity for ADDITION / CONSUMPTION / WASTAGE */
  quantityDelta: number;
  unitCost?: number | null;
  totalCost?: number | null;
  supplierName?: string | null;
  orderId?: string | null;
  reason?: string | null;
  performedById?: string | null;
}

export async function applyStockMovement(
  tx: Prisma.TransactionClient,
  input: ApplyStockMovementInput
) {
  const ingredient = await tx.ingredient.findUnique({
    where: { id: input.ingredientId },
  });

  if (!ingredient) {
    throw new AppError("Ingredient not found.", 404);
  }

  const roundedDelta = roundStockQty(input.quantityDelta);
  if (roundedDelta === 0) {
    throw new AppError("Stock movement quantity must be non-zero.", 400);
  }

  if (input.type === StockMovementType.ADDITION && roundedDelta < 0) {
    throw new AppError("Stock addition quantity must be positive.", 400);
  }

  if (
    (input.type === StockMovementType.CONSUMPTION || input.type === StockMovementType.WASTAGE) &&
    roundedDelta > 0
  ) {
    throw new AppError("Consumption and wastage quantities are applied as deductions.", 400);
  }

  const nextBalance = roundStockQty(ingredient.currentStock + roundedDelta);
  if (nextBalance < 0) {
    throw new AppError(
      `Insufficient stock for "${ingredient.name}" (available: ${ingredient.currentStock} ${getUnitShortLabel(ingredient.unit)}).`,
      409
    );
  }

  const resolvedUnitCost =
    input.type === StockMovementType.ADDITION && input.unitCost !== undefined
      ? input.unitCost
      : undefined;

  const resolvedTotalCost =
    input.type === StockMovementType.ADDITION
      ? (input.totalCost ??
        (resolvedUnitCost !== undefined && resolvedUnitCost !== null
          ? Math.round(Math.abs(roundedDelta) * resolvedUnitCost)
          : null))
      : null;

  const updatedIngredient = await tx.ingredient.update({
    where: { id: ingredient.id },
    data: {
      currentStock: nextBalance,
      ...(resolvedUnitCost !== undefined ? { costPerUnit: resolvedUnitCost } : {}),
      ...(input.type === StockMovementType.ADDITION && input.supplierName
        ? { supplierName: input.supplierName }
        : {}),
    },
  });

  const movement = await tx.stockMovement.create({
    data: {
      ingredientId: ingredient.id,
      type: input.type,
      quantityDelta: roundedDelta,
      balanceAfter: nextBalance,
      unitCost: resolvedUnitCost ?? null,
      totalCost: resolvedTotalCost,
      supplierName: input.supplierName?.trim() || null,
      orderId: input.orderId ?? null,
      reason: input.reason?.trim() || null,
      performedById: input.performedById ?? null,
    },
  });

  return { ingredient: updatedIngredient, movement };
}

/**
 * Recipe-ready hook designed for automatic ingredient deduction when an order enters preparation.
 * Connects Product -> ProductIngredient recipes to StockMovement (type: CONSUMPTION, orderId linked).
 */
export async function deductRecipeIngredientsForOrder(
  tx: Prisma.TransactionClient,
  params: {
    orderId: string;
    orderNumber: string;
    items: Array<{ productId: string | null; quantity: number }>;
    performedById?: string | null;
  }
) {
  const productIds = Array.from(
    new Set(params.items.map((item) => item.productId).filter((id): id is string => Boolean(id)))
  );
  if (productIds.length === 0) return [];

  const recipeRows = await tx.productIngredient.findMany({
    where: { productId: { in: productIds } },
  });
  if (recipeRows.length === 0) return [];

  const requiredByIngredient = new Map<string, number>();
  for (const orderItem of params.items) {
    if (!orderItem.productId) continue;
    const productRecipes = recipeRows.filter((r) => r.productId === orderItem.productId);
    for (const r of productRecipes) {
      const totalNeed = roundStockQty(r.quantityRequired * orderItem.quantity);
      if (totalNeed <= 0) continue;
      requiredByIngredient.set(
        r.ingredientId,
        roundStockQty((requiredByIngredient.get(r.ingredientId) ?? 0) + totalNeed)
      );
    }
  }

  const results = [];
  for (const [ingredientId, qtyToConsume] of requiredByIngredient.entries()) {
    const applied = await applyStockMovement(tx, {
      ingredientId,
      type: StockMovementType.CONSUMPTION,
      quantityDelta: -qtyToConsume,
      orderId: params.orderId,
      reason: `Auto-deducted for Order ${params.orderNumber}`,
      performedById: params.performedById ?? null,
    });
    results.push(applied);
  }

  return results;
}
