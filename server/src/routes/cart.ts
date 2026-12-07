import { DietType, RoleCode } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const MAX_ITEM_QUANTITY = 20;
const requireCartCustomer = [authenticate, requireRole(RoleCode.CUSTOMER, RoleCode.ADMIN)] as const;

const addItemSchema = z.object({
  productId: z.string().trim().min(1, "Product ID is required."),
  variantId: z.string().trim().min(1).nullable().optional(),
  addonIds: z.array(z.string().trim().min(1)).optional().default([]),
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number.")
    .min(1, "Quantity must be at least 1.")
    .max(MAX_ITEM_QUANTITY, `Maximum quantity per item is ${MAX_ITEM_QUANTITY}.`)
    .default(1),
});

const updateQuantitySchema = z.object({
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number.")
    .min(0, "Quantity cannot be negative.")
    .max(MAX_ITEM_QUANTITY, `Maximum quantity per item is ${MAX_ITEM_QUANTITY}.`),
});

const guestItemSchema = z.object({
  key: z.string().trim().min(1).max(160).optional(),
  productId: z.string().trim().min(1, "Product ID is required."),
  variantId: z.string().trim().min(1).nullable().optional(),
  addonIds: z.array(z.string().trim().min(1)).optional().default([]),
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number.")
    .min(1, "Quantity must be at least 1.")
    .max(MAX_ITEM_QUANTITY, `Maximum quantity per item is ${MAX_ITEM_QUANTITY}.`),
  snapshotUnitPrice: z.coerce.number().int().min(0).optional(),
});

const guestValidateSchema = z.object({
  items: z.array(guestItemSchema).max(50, "Maximum 50 distinct cart entries supported."),
});

export function normalizeAddonIds(rawAddonIds: string[] = []): string[] {
  return Array.from(new Set(rawAddonIds.map((id) => id.trim()).filter(Boolean))).sort();
}

export function buildConfigSignature(variantId: string | null, sortedAddonIds: string[]): string {
  return `${variantId ?? "base"}::${sortedAddonIds.join(",")}`;
}

export interface ReconciledCartItem {
  id: string;
  key: string;
  productId: string;
  productName: string;
  productSlug: string;
  imageUrl: string;
  dietType: DietType;
  categoryName: string;
  categorySlug: string;
  prepTimeMins: number;
  variantId: string | null;
  variantLabel: string | null;
  addons: Array<{
    id: string;
    name: string;
    price: number;
    dietType: DietType;
    isAvailable: boolean;
  }>;
  quantity: number;
  isAvailable: boolean;
  unavailableReason: string | null;
  previousUnitPrice: number;
  unitOriginalPrice: number;
  unitPrice: number;
  unitSavings: number;
  priceChanged: boolean;
  priceChangeDirection: "increased" | "decreased" | null;
  lineOriginalTotal: number;
  lineTotal: number;
  lineSavings: number;
}

export interface ReconciledCartPayload {
  mode: "authenticated" | "guest";
  items: ReconciledCartItem[];
  itemCount: number;
  availableItemCount: number;
  unavailableItemCount: number;
  totalQuantity: number;
  originalSubtotal: number;
  subtotal: number;
  totalSavings: number;
  hasUnavailableItems: boolean;
  hasPriceChanges: boolean;
  currency: "INR";
}

function summarizeCartItems(
  mode: "authenticated" | "guest",
  items: ReconciledCartItem[]
): ReconciledCartPayload {
  let availableItemCount = 0;
  let unavailableItemCount = 0;
  let totalQuantity = 0;
  let originalSubtotal = 0;
  let subtotal = 0;
  let hasPriceChanges = false;

  for (const item of items) {
    if (item.isAvailable) {
      availableItemCount += 1;
      totalQuantity += item.quantity;
      originalSubtotal += item.lineOriginalTotal;
      subtotal += item.lineTotal;
      if (item.priceChanged) {
        hasPriceChanges = true;
      }
    } else {
      unavailableItemCount += 1;
    }
  }

  return {
    mode,
    items,
    itemCount: items.length,
    availableItemCount,
    unavailableItemCount,
    totalQuantity,
    originalSubtotal,
    subtotal,
    totalSavings: Math.max(0, originalSubtotal - subtotal),
    hasUnavailableItems: unavailableItemCount > 0,
    hasPriceChanges,
    currency: "INR",
  };
}

async function validateProductSelectionForAdd(input: {
  productId: string;
  variantId?: string | null;
  addonIds: string[];
}) {
  const product = await prisma.product.findUnique({
    where: { id: input.productId },
    include: {
      category: {
        select: { id: true, name: true, slug: true, isActive: true },
      },
      variants: {
        orderBy: { sortOrder: "asc" },
      },
      addons: {
        orderBy: { price: "asc" },
      },
    },
  });

  if (!product) {
    throw new AppError("Product not found.", 404);
  }

  if (!product.isActive || !product.category.isActive) {
    throw new AppError("This product is currently unavailable.", 409);
  }

  if (!product.isAvailable) {
    throw new AppError(`${product.name} is currently unavailable.`, 409);
  }

  let selectedVariant: (typeof product.variants)[number] | null = null;
  if (input.variantId) {
    const matched = product.variants.find((v) => v.id === input.variantId);
    if (!matched) {
      throw new AppError("Selected variant does not belong to this product.", 400);
    }
    if (!matched.isAvailable) {
      throw new AppError(`Variant "${matched.label}" is currently unavailable.`, 409);
    }
    selectedVariant = matched;
  } else if (product.variants.length > 0) {
    const defaultAvailable =
      product.variants.find((v) => v.isDefault && v.isAvailable) ??
      product.variants.find((v) => v.isAvailable) ??
      null;
    if (!defaultAvailable) {
      throw new AppError(`No available portion sizes remain for ${product.name}.`, 409);
    }
    selectedVariant = defaultAvailable;
  }

  const sortedAddonIds = normalizeAddonIds(input.addonIds);
  const selectedAddons: (typeof product.addons)[number][] = [];
  for (const addonId of sortedAddonIds) {
    const matched = product.addons.find((a) => a.id === addonId);
    if (!matched) {
      throw new AppError("One or more selected add-ons do not belong to this product.", 400);
    }
    if (!matched.isAvailable) {
      throw new AppError(`Add-on "${matched.name}" is currently unavailable.`, 409);
    }
    selectedAddons.push(matched);
  }

  const variantOriginalPrice = selectedVariant ? selectedVariant.price : product.basePrice;
  const variantSellingPrice = selectedVariant
    ? (selectedVariant.discountedPrice ?? selectedVariant.price)
    : (product.discountedPrice ?? product.basePrice);
  const addonsTotal = selectedAddons.reduce((sum, addon) => sum + addon.price, 0);

  const unitOriginalPrice = variantOriginalPrice + addonsTotal;
  const unitPrice = variantSellingPrice + addonsTotal;
  const configSignature = buildConfigSignature(selectedVariant?.id ?? null, sortedAddonIds);

  return {
    product,
    selectedVariant,
    selectedAddons,
    sortedAddonIds,
    configSignature,
    unitOriginalPrice,
    unitPrice,
  };
}

function reconcileLineAgainstProduct(params: {
  id: string;
  key: string;
  quantity: number;
  snapshotUnitPrice?: number;
  expectedVariantId: string | null;
  expectedHasVariant: boolean;
  expectedAddonIds: string[];
  product: {
    id: string;
    name: string;
    slug: string;
    imageUrl: string;
    dietType: DietType;
    basePrice: number;
    discountedPrice: number | null;
    isActive: boolean;
    isAvailable: boolean;
    prepTimeMins: number;
    category: { name: string; slug: string; isActive: boolean };
    variants: Array<{
      id: string;
      label: string;
      price: number;
      discountedPrice: number | null;
      isDefault: boolean;
      isAvailable: boolean;
    }>;
    addons: Array<{
      id: string;
      name: string;
      price: number;
      dietType: DietType;
      isAvailable: boolean;
    }>;
  } | null;
}): ReconciledCartItem {
  const { product, expectedVariantId, expectedHasVariant, expectedAddonIds, quantity } = params;

  if (!product) {
    return {
      id: params.id,
      key: params.key,
      productId: "",
      productName: "Unavailable Item",
      productSlug: "",
      imageUrl:
        "https://res.cloudinary.com/ieexmllk/image/upload/v1796619131/akshav-cafe/products/hero-cafe.jpg",
      dietType: DietType.VEG,
      categoryName: "Menu",
      categorySlug: "menu",
      prepTimeMins: 15,
      variantId: expectedVariantId,
      variantLabel: null,
      addons: [],
      quantity,
      isAvailable: false,
      unavailableReason: "This item is no longer on the menu.",
      previousUnitPrice: params.snapshotUnitPrice ?? 0,
      unitOriginalPrice: 0,
      unitPrice: 0,
      unitSavings: 0,
      priceChanged: false,
      priceChangeDirection: null,
      lineOriginalTotal: 0,
      lineTotal: 0,
      lineSavings: 0,
    };
  }

  let unavailableReason: string | null = null;
  if (!product.isActive || !product.category.isActive) {
    unavailableReason = "This dish is currently off the active menu.";
  } else if (!product.isAvailable) {
    unavailableReason = `${product.name} is currently unavailable.`;
  }

  let matchedVariant: (typeof product.variants)[number] | null = null;
  if (expectedVariantId) {
    matchedVariant = product.variants.find((v) => v.id === expectedVariantId) ?? null;
    if (!matchedVariant) {
      unavailableReason ??= "Selected portion option is no longer available.";
    } else if (!matchedVariant.isAvailable) {
      unavailableReason ??= `Portion "${matchedVariant.label}" is currently unavailable.`;
    }
  } else if (expectedHasVariant) {
    unavailableReason ??= "Selected portion option was removed.";
  } else if (product.variants.length > 0) {
    // Product gained variants after a baseless item was stored
    matchedVariant =
      product.variants.find((v) => v.isDefault && v.isAvailable) ??
      product.variants.find((v) => v.isAvailable) ??
      null;
    if (!matchedVariant) {
      unavailableReason ??= "No available portion sizes remain for this product.";
    }
  }

  const resolvedAddons: ReconciledCartItem["addons"] = [];
  for (const addonId of expectedAddonIds) {
    const matched = product.addons.find((a) => a.id === addonId);
    if (!matched) {
      unavailableReason ??= "One or more selected add-ons are no longer available.";
    } else {
      resolvedAddons.push({
        id: matched.id,
        name: matched.name,
        price: matched.price,
        dietType: matched.dietType,
        isAvailable: matched.isAvailable,
      });
      if (!matched.isAvailable) {
        unavailableReason ??= `Add-on "${matched.name}" is currently unavailable.`;
      }
    }
  }

  const isAvailable = unavailableReason === null;

  const variantOriginalPrice = matchedVariant ? matchedVariant.price : product.basePrice;
  const variantSellingPrice = matchedVariant
    ? (matchedVariant.discountedPrice ?? matchedVariant.price)
    : (product.discountedPrice ?? product.basePrice);
  const addonsTotal = resolvedAddons.reduce((sum, a) => sum + a.price, 0);

  const unitOriginalPrice = variantOriginalPrice + addonsTotal;
  const unitPrice = variantSellingPrice + addonsTotal;
  const unitSavings = Math.max(0, unitOriginalPrice - unitPrice);
  const previousUnitPrice = params.snapshotUnitPrice ?? unitPrice;
  const priceChanged = isAvailable && unitPrice !== previousUnitPrice;
  const priceChangeDirection = !priceChanged
    ? null
    : unitPrice > previousUnitPrice
      ? "increased"
      : "decreased";

  const lineOriginalTotal = isAvailable ? unitOriginalPrice * quantity : 0;
  const lineTotal = isAvailable ? unitPrice * quantity : 0;
  const lineSavings = Math.max(0, lineOriginalTotal - lineTotal);

  return {
    id: params.id,
    key: params.key,
    productId: product.id,
    productName: product.name,
    productSlug: product.slug,
    imageUrl: product.imageUrl,
    dietType: product.dietType,
    categoryName: product.category.name,
    categorySlug: product.category.slug,
    prepTimeMins: product.prepTimeMins,
    variantId: matchedVariant?.id ?? expectedVariantId,
    variantLabel: matchedVariant?.label ?? null,
    addons: resolvedAddons,
    quantity,
    isAvailable,
    unavailableReason,
    previousUnitPrice,
    unitOriginalPrice,
    unitPrice,
    unitSavings,
    priceChanged,
    priceChangeDirection,
    lineOriginalTotal,
    lineTotal,
    lineSavings,
  };
}

export async function fetchReconciledCustomerCart(userId: string): Promise<ReconciledCartPayload> {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: {
      items: {
        orderBy: { createdAt: "asc" },
        include: {
          product: {
            include: {
              category: { select: { name: true, slug: true, isActive: true } },
              variants: { orderBy: { sortOrder: "asc" } },
              addons: { orderBy: { price: "asc" } },
            },
          },
        },
      },
    },
  });

  if (!cart || cart.items.length === 0) {
    return summarizeCartItems("authenticated", []);
  }

  const reconciledItems = cart.items.map((item) => {
    const expectedHasVariant = !item.configSignature.startsWith("base::");
    return reconcileLineAgainstProduct({
      id: item.id,
      key: `${item.productId}::${item.configSignature}`,
      quantity: item.quantity,
      snapshotUnitPrice: item.snapshotUnitPrice,
      expectedVariantId: item.variantId,
      expectedHasVariant,
      expectedAddonIds: item.addonIds,
      product: item.product,
    });
  });

  return summarizeCartItems("authenticated", reconciledItems);
}

// ============================================================================
// Public Guest Cart Validation & Repricing
// ============================================================================

// POST /api/cart/validate — validates guest cart items, availability, and live DB pricing
router.post(
  "/validate",
  asyncHandler(async (req, res) => {
    const parsed = guestValidateSchema.parse(req.body ?? {});
    if (parsed.items.length === 0) {
      res.json(summarizeCartItems("guest", []));
      return;
    }

    const productIds = Array.from(new Set(parsed.items.map((item) => item.productId)));
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      include: {
        category: { select: { name: true, slug: true, isActive: true } },
        variants: { orderBy: { sortOrder: "asc" } },
        addons: { orderBy: { price: "asc" } },
      },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    const reconciledItems = parsed.items.map((item, idx) => {
      const sortedAddonIds = normalizeAddonIds(item.addonIds);
      const variantId = item.variantId ?? null;
      const sig = buildConfigSignature(variantId, sortedAddonIds);
      const key = item.key ?? `${item.productId}::${sig}`;

      return reconcileLineAgainstProduct({
        id: key || `guest_${idx}`,
        key,
        quantity: item.quantity,
        snapshotUnitPrice: item.snapshotUnitPrice,
        expectedVariantId: variantId,
        expectedHasVariant: Boolean(variantId),
        expectedAddonIds: sortedAddonIds,
        product: productMap.get(item.productId) ?? null,
      });
    });

    res.json(summarizeCartItems("guest", reconciledItems));
  })
);

// ============================================================================
// Authenticated Customer Persisted Cart Routes
// ============================================================================

// GET /api/cart — loads & reconciles persisted customer cart
router.get(
  "/",
  ...requireCartCustomer,
  asyncHandler(async (req, res) => {
    const cart = await fetchReconciledCustomerCart(req.auth!.userId);
    res.json(cart);
  })
);

// POST /api/cart/items — adds validated product configuration to persisted customer cart
router.post(
  "/items",
  ...requireCartCustomer,
  asyncHandler(async (req, res) => {
    const parsed = addItemSchema.parse(req.body ?? {});
    const validated = await validateProductSelectionForAdd({
      productId: parsed.productId,
      variantId: parsed.variantId,
      addonIds: parsed.addonIds,
    });

    await prisma.$transaction(async (tx) => {
      const cart = await tx.cart.upsert({
        where: { userId: req.auth!.userId },
        update: {},
        create: { userId: req.auth!.userId },
      });

      const existingItem = await tx.cartItem.findUnique({
        where: {
          cartId_productId_configSignature: {
            cartId: cart.id,
            productId: validated.product.id,
            configSignature: validated.configSignature,
          },
        },
      });

      if (existingItem) {
        const nextQuantity = existingItem.quantity + parsed.quantity;
        if (nextQuantity > MAX_ITEM_QUANTITY) {
          throw new AppError(
            `Maximum quantity of ${MAX_ITEM_QUANTITY} per configuration exceeded.`,
            400
          );
        }

        await tx.cartItem.update({
          where: { id: existingItem.id },
          data: {
            quantity: nextQuantity,
            snapshotUnitPrice: validated.unitPrice,
          },
        });
      } else {
        await tx.cartItem.create({
          data: {
            cartId: cart.id,
            productId: validated.product.id,
            variantId: validated.selectedVariant?.id ?? null,
            addonIds: validated.sortedAddonIds,
            configSignature: validated.configSignature,
            quantity: parsed.quantity,
            snapshotUnitPrice: validated.unitPrice,
          },
        });
      }
    });

    const updatedCart = await fetchReconciledCustomerCart(req.auth!.userId);
    res.status(201).json({
      message: `${validated.product.name} added to cart.`,
      cart: updatedCart,
    });
  })
);

// PATCH /api/cart/items/:itemId — updates item quantity (0 deletes) after verifying ownership & availability
router.patch(
  "/items/:itemId",
  ...requireCartCustomer,
  asyncHandler(async (req, res) => {
    const itemId = String(req.params.itemId ?? "").trim();
    if (!itemId) {
      throw new AppError("Cart item ID is required.", 400);
    }

    const { quantity } = updateQuantitySchema.parse(req.body ?? {});

    const existing = await prisma.cartItem.findUnique({
      where: { id: itemId },
      include: {
        cart: { select: { userId: true } },
      },
    });

    if (!existing) {
      throw new AppError("Cart item not found.", 404);
    }

    if (existing.cart.userId !== req.auth!.userId) {
      throw new AppError("Forbidden: you can only modify your own cart.", 403);
    }

    if (quantity === 0) {
      await prisma.cartItem.delete({ where: { id: itemId } });
      const updatedCart = await fetchReconciledCustomerCart(req.auth!.userId);
      res.json({
        message: "Item removed from cart.",
        cart: updatedCart,
      });
      return;
    }

    const validated = await validateProductSelectionForAdd({
      productId: existing.productId,
      variantId: existing.variantId,
      addonIds: existing.addonIds,
    });

    await prisma.cartItem.update({
      where: { id: itemId },
      data: {
        quantity,
        snapshotUnitPrice: validated.unitPrice,
      },
    });

    const updatedCart = await fetchReconciledCustomerCart(req.auth!.userId);
    res.json({
      message: "Cart quantity updated.",
      cart: updatedCart,
    });
  })
);

// DELETE /api/cart/items/:itemId — removes a single item owned by the customer
router.delete(
  "/items/:itemId",
  ...requireCartCustomer,
  asyncHandler(async (req, res) => {
    const itemId = String(req.params.itemId ?? "").trim();
    if (!itemId) {
      throw new AppError("Cart item ID is required.", 400);
    }

    const existing = await prisma.cartItem.findUnique({
      where: { id: itemId },
      include: {
        cart: { select: { userId: true } },
      },
    });

    if (!existing) {
      throw new AppError("Cart item not found.", 404);
    }

    if (existing.cart.userId !== req.auth!.userId) {
      throw new AppError("Forbidden: you can only modify your own cart.", 403);
    }

    await prisma.cartItem.delete({ where: { id: itemId } });

    const updatedCart = await fetchReconciledCustomerCart(req.auth!.userId);
    res.json({
      message: "Item removed from cart.",
      cart: updatedCart,
    });
  })
);

// DELETE /api/cart — clears all items in the authenticated customer's cart
router.delete(
  "/",
  ...requireCartCustomer,
  asyncHandler(async (req, res) => {
    const cart = await prisma.cart.findUnique({
      where: { userId: req.auth!.userId },
      select: { id: true },
    });

    if (cart) {
      await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    }

    res.json({
      message: "Shopping cart cleared.",
      cart: summarizeCartItems("authenticated", []),
    });
  })
);

// POST /api/cart/acknowledge-prices — syncs snapshotUnitPrice to current DB prices after user reviews price change
router.post(
  "/acknowledge-prices",
  ...requireCartCustomer,
  asyncHandler(async (req, res) => {
    const currentCart = await fetchReconciledCustomerCart(req.auth!.userId);

    const updates = currentCart.items.filter((item) => item.isAvailable && item.priceChanged);
    if (updates.length > 0) {
      await prisma.$transaction(
        updates.map((item) =>
          prisma.cartItem.update({
            where: { id: item.id },
            data: { snapshotUnitPrice: item.unitPrice },
          })
        )
      );
    }

    const updatedCart = await fetchReconciledCustomerCart(req.auth!.userId);
    res.json({
      message: "Cart prices updated.",
      cart: updatedCart,
    });
  })
);

// POST /api/cart/merge — safely validates & merges guest cart items into customer cart upon sign-in
router.post(
  "/merge",
  ...requireCartCustomer,
  asyncHandler(async (req, res) => {
    const parsed = guestValidateSchema.parse(req.body ?? {});
    if (parsed.items.length === 0) {
      const cart = await fetchReconciledCustomerCart(req.auth!.userId);
      res.json({ mergedCount: 0, skippedCount: 0, cart });
      return;
    }

    let mergedCount = 0;
    let skippedCount = 0;

    const cart = await prisma.cart.upsert({
      where: { userId: req.auth!.userId },
      update: {},
      create: { userId: req.auth!.userId },
    });

    for (const candidate of parsed.items) {
      try {
        const validated = await validateProductSelectionForAdd({
          productId: candidate.productId,
          variantId: candidate.variantId,
          addonIds: candidate.addonIds,
        });

        const existing = await prisma.cartItem.findUnique({
          where: {
            cartId_productId_configSignature: {
              cartId: cart.id,
              productId: validated.product.id,
              configSignature: validated.configSignature,
            },
          },
        });

        if (existing) {
          const cappedQuantity = Math.min(
            MAX_ITEM_QUANTITY,
            existing.quantity + candidate.quantity
          );
          await prisma.cartItem.update({
            where: { id: existing.id },
            data: {
              quantity: cappedQuantity,
              snapshotUnitPrice:
                candidate.snapshotUnitPrice ?? existing.snapshotUnitPrice ?? validated.unitPrice,
            },
          });
        } else {
          await prisma.cartItem.create({
            data: {
              cartId: cart.id,
              productId: validated.product.id,
              variantId: validated.selectedVariant?.id ?? null,
              addonIds: validated.sortedAddonIds,
              configSignature: validated.configSignature,
              quantity: candidate.quantity,
              snapshotUnitPrice: candidate.snapshotUnitPrice ?? validated.unitPrice,
            },
          });
        }
        mergedCount += 1;
      } catch {
        skippedCount += 1;
      }
    }

    const updatedCart = await fetchReconciledCustomerCart(req.auth!.userId);
    res.json({
      mergedCount,
      skippedCount,
      cart: updatedCart,
    });
  })
);

export default router;
