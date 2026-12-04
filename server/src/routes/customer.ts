import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";
import { normalizeMobileNumber } from "./auth.js";

const router = Router();

const MOBILE_REGEX = /^[6-9]\d{9}$/;

const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(80, "Full name must be 80 characters or fewer.")
    .optional(),
  phone: z
    .string()
    .trim()
    .transform(normalizeMobileNumber)
    .refine((val) => MOBILE_REGEX.test(val), "Please enter a valid 10-digit mobile number.")
    .optional(),
});

// GET /api/customer/profile — returns authenticated customer's profile details
router.get(
  "/profile",
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        createdAt: true,
        role: {
          select: {
            code: true,
            name: true,
          },
        },
      },
    });

    if (!user) {
      throw new AppError("Customer profile not found.", 404);
    }

    res.json({
      profile: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role.code,
        roleName: user.role.name,
        createdAt: user.createdAt,
      },
    });
  })
);

// PATCH /api/customer/profile — updates authenticated customer's name / mobile number
router.patch(
  "/profile",
  asyncHandler(async (req, res) => {
    const parsed = updateProfileSchema.parse(req.body ?? {});

    if (parsed.fullName === undefined && parsed.phone === undefined) {
      throw new AppError("Provide fullName or phone to update your profile.", 400);
    }

    if (parsed.phone) {
      const existingPhone = await prisma.user.findFirst({
        where: {
          phone: parsed.phone,
          NOT: { id: req.auth!.userId },
        },
        select: { id: true },
      });

      if (existingPhone) {
        throw new AppError("An account with this mobile number already exists.", 409);
      }
    }

    const updated = await prisma.user.update({
      where: { id: req.auth!.userId },
      data: {
        ...(parsed.fullName !== undefined ? { fullName: parsed.fullName } : {}),
        ...(parsed.phone !== undefined ? { phone: parsed.phone } : {}),
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        createdAt: true,
        role: {
          select: {
            code: true,
            name: true,
          },
        },
      },
    });

    res.json({
      message: "Profile updated successfully.",
      profile: {
        id: updated.id,
        fullName: updated.fullName,
        email: updated.email,
        phone: updated.phone,
        role: updated.role.code,
        roleName: updated.role.name,
        createdAt: updated.createdAt,
      },
    });
  })
);

export default router;
