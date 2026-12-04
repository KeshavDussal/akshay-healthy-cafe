import { Router } from "express";
import adminCategoriesRouter from "./adminCategories.js";
import adminDeliverySettingsRouter from "./adminDeliverySettings.js";

const router = Router();

// Baseline admin verification route (protected by authenticate + ADMIN role + admin:access)
router.get("/status", (req, res) => {
  res.json({
    ok: true,
    scope: "admin",
    userId: req.auth?.userId,
    role: req.auth?.role,
    permissions: req.auth?.permissions ?? [],
  });
});

router.use("/categories", adminCategoriesRouter);
router.use("/delivery-settings", adminDeliverySettingsRouter);

export default router;
