import { Router } from "express";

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

export default router;
