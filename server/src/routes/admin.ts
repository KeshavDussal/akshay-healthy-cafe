import { Router } from "express";
import { PERMISSIONS } from "../lib/permissions.js";
import { requirePermission } from "../middleware/auth.js";
import adminCategoriesRouter from "./adminCategories.js";
import adminCouponsRouter from "./adminCoupons.js";
import adminCustomersRouter from "./adminCustomers.js";
import adminDashboardRouter from "./adminDashboard.js";
import adminDeliverySettingsRouter from "./adminDeliverySettings.js";
import adminExpensesRouter from "./adminExpenses.js";
import adminInventoryRouter from "./adminInventory.js";
import adminLoyaltyRouter from "./adminLoyalty.js";
import adminNotificationsRouter from "./adminNotifications.js";
import adminOrdersRouter from "./adminOrders.js";
import adminPartyOrdersRouter from "./adminPartyOrders.js";
import adminProductsRouter from "./adminProducts.js";
import adminReportsRouter from "./adminReports.js";
import adminSubscriptionsRouter from "./adminSubscriptions.js";
import adminWebsiteSettingsRouter from "./adminWebsiteSettings.js";

const router = Router();

// Baseline admin verification route (protected by authenticate + ADMIN role + admin:access)
router.get("/status", (req, res) => {
  res.json({
    ok: true,
    scope: "admin",
    userId: req.auth?.userId,
    email: req.auth?.email,
    fullName: req.auth?.fullName,
    role: req.auth?.role,
    permissions: req.auth?.permissions ?? [],
    sessionExpiresAt: req.auth?.exp ? new Date(req.auth.exp * 1000).toISOString() : null,
  });
});

router.use("/dashboard", adminDashboardRouter);
router.use("/reports", adminReportsRouter);
router.use("/expenses", adminExpensesRouter);
router.use("/orders", requirePermission(PERMISSIONS.ORDERS_MANAGE), adminOrdersRouter);
router.use("/party-orders", adminPartyOrdersRouter);
router.use("/subscriptions", adminSubscriptionsRouter);
router.use("/customers", requirePermission(PERMISSIONS.USERS_MANAGE), adminCustomersRouter);
router.use("/loyalty", adminLoyaltyRouter);
router.use("/notifications", adminNotificationsRouter);
router.use("/inventory", requirePermission(PERMISSIONS.INVENTORY_MANAGE), adminInventoryRouter);
router.use("/coupons", requirePermission(PERMISSIONS.MENU_WRITE), adminCouponsRouter);
router.use("/products", adminProductsRouter);
router.use("/categories", adminCategoriesRouter);
router.use("/delivery-settings", adminDeliverySettingsRouter);
router.use("/website-settings", adminWebsiteSettingsRouter);

export default router;
