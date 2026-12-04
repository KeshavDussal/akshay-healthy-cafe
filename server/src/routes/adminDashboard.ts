import { Router } from "express";
import { z } from "zod";
import { fetchAdminDashboardData } from "../lib/adminDashboard.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const dashboardQuerySchema = z.object({
  preset: z.enum(["7d", "30d", "month", "custom"]).optional().default("7d"),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
  month: z.string().trim().optional(),
});

// GET /api/admin/dashboard — live KPIs, revenue chart series, bestsellers, and recent activity
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const query = dashboardQuerySchema.parse(req.query);
    const dashboard = await fetchAdminDashboardData(query);
    res.json(dashboard);
  })
);

export default router;
