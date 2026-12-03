import { Router } from "express";
import { clearAuthCookie } from "../lib/jwt.js";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

// GET /api/auth/me — returns active authenticated user, role, and RBAC permissions
router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({
      user: {
        id: req.auth!.userId,
        email: req.auth!.email,
        fullName: req.auth!.fullName,
        role: req.auth!.role,
        permissions: req.auth!.permissions,
      },
    });
  })
);

// POST /api/auth/logout — revokes current token JTI and clears HTTP-only auth cookie
router.post(
  "/logout",
  authenticate,
  asyncHandler(async (req, res) => {
    const { jti, userId, exp } = req.auth!;
    await prisma.revokedToken.upsert({
      where: { jti },
      update: {},
      create: {
        jti,
        userId,
        expiresAt: new Date(exp * 1000),
      },
    });

    clearAuthCookie(res);
    res.json({ message: "Logged out successfully." });
  })
);

// POST /api/auth/logout-all — increments tokenVersion to invalidate all active sessions
router.post(
  "/logout-all",
  authenticate,
  asyncHandler(async (req, res) => {
    const { userId } = req.auth!;
    await prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });

    clearAuthCookie(res);
    res.json({ message: "All active sessions invalidated." });
  })
);

export default router;
