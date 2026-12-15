import crypto from "node:crypto";
import { RoleCode } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { clearAuthCookie, setAuthCookie, signAuthToken } from "../lib/jwt.js";
import { applyReferralCodeForUser, ensureLoyaltyAccount } from "../lib/loyalty.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { PERMISSIONS } from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import {
  authenticate,
  optionalAuthenticate,
  requirePermission,
  requireRole,
} from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

const MOBILE_REGEX = /^[6-9]\d{9}$/;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeMobileNumber(raw: string): string {
  const digits = raw.replace(/[\s\-()]/g, "");
  if (digits.startsWith("+91") && digits.length === 13) {
    return digits.slice(3);
  }
  if (digits.startsWith("91") && digits.length === 12) {
    return digits.slice(2);
  }
  return digits;
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long.")
  .max(128, "Password must be 128 characters or fewer.")
  .refine(
    (val) => /[A-Za-z]/.test(val) && /\d/.test(val),
    "Password must include at least one letter and one number."
  );

const mobileSchema = z
  .string()
  .trim()
  .transform(normalizeMobileNumber)
  .refine((val) => MOBILE_REGEX.test(val), "Please enter a valid 10-digit Indian mobile number.");

const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(80, "Full name must be 80 characters or fewer."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(160)
    .transform(normalizeEmail),
  phone: mobileSchema,
  password: strongPasswordSchema,
  referralCode: z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (typeof val !== "string") return undefined;
      const trimmed = val.trim().toUpperCase();
      return trimmed.length > 0 ? trimmed : undefined;
    }),
});

const loginSchema = z
  .object({
    identifier: z.string().trim().min(3, "Email or mobile number is required.").optional(),
    email: z.string().trim().min(3).optional(),
    password: z.string().min(1, "Password is required."),
  })
  .superRefine((data, ctx) => {
    if (!data.identifier && !data.email) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["identifier"],
        message: "Email address or mobile number is required.",
      });
    }
  });

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required."),
  newPassword: strongPasswordSchema,
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").transform(normalizeEmail),
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, "Invalid password reset token."),
  newPassword: strongPasswordSchema,
});

interface UserWithRolePermissions {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: {
    code: RoleCode;
    permissions: Array<{ permission: { key: string } }>;
  };
}

function serializeAuthUser(user: UserWithRolePermissions) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone ?? null,
    role: user.role.code,
    permissions: user.role.permissions.map((rp) => rp.permission.key),
  };
}

// POST /api/auth/register — public registration (CUSTOMER accounts only)
router.post(
  "/register",
  asyncHandler(async (req, res) => {
    if (req.body && typeof req.body === "object") {
      const candidateRole =
        (req.body as Record<string, unknown>).role ??
        (req.body as Record<string, unknown>).roleCode;
      if (candidateRole !== undefined && candidateRole !== RoleCode.CUSTOMER) {
        throw new AppError("Public registration is restricted to customer accounts only.", 403);
      }
    }

    const { fullName, email, phone, password, referralCode } = registerSchema.parse(req.body ?? {});

    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { phone }],
      },
      select: { email: true, phone: true },
    });

    if (existing) {
      if (existing.email === email) {
        throw new AppError("An account with this email address already exists.", 409);
      }
      throw new AppError("An account with this mobile number already exists.", 409);
    }

    const customerRole = await prisma.role.findUnique({
      where: { code: RoleCode.CUSTOMER },
    });

    if (!customerRole || !customerRole.isActive) {
      throw new AppError("Customer registration is currently unavailable.", 503);
    }

    const passwordHash = await hashPassword(password);
    const hasLoyaltyModel =
      typeof (prisma as Partial<typeof prisma>).loyaltyAccount?.findUnique === "function";

    let referralLinked = false;
    const created =
      referralCode && hasLoyaltyModel
        ? await prisma.$transaction(async (tx) => {
            const newUser = await tx.user.create({
              data: {
                roleId: customerRole.id,
                fullName,
                email,
                phone,
                passwordHash,
              },
              include: {
                role: {
                  include: {
                    permissions: {
                      include: {
                        permission: true,
                      },
                    },
                  },
                },
              },
            });

            await ensureLoyaltyAccount(tx, newUser.id, newUser.fullName);
            await applyReferralCodeForUser({
              tx,
              referredUserId: newUser.id,
              rawReferralCode: referralCode,
            });
            referralLinked = true;
            return newUser;
          })
        : await prisma.user.create({
            data: {
              roleId: customerRole.id,
              fullName,
              email,
              phone,
              passwordHash,
            },
            include: {
              role: {
                include: {
                  permissions: {
                    include: {
                      permission: true,
                    },
                  },
                },
              },
            },
          });

    if (!referralLinked && hasLoyaltyModel) {
      await ensureLoyaltyAccount(prisma, created.id, created.fullName).catch(() => undefined);
    }

    const { token } = signAuthToken({
      userId: created.id,
      role: created.role.code,
      tokenVersion: created.tokenVersion,
    });

    setAuthCookie(res, token);

    res.status(201).json({
      message: referralLinked
        ? "Customer account created and referral code linked!"
        : "Customer account created successfully.",
      referralLinked,
      user: serializeAuthUser(created),
    });
  })
);

async function resolveLoginCandidate(rawBody: unknown) {
  const parsed = loginSchema.parse(rawBody ?? {});
  const rawIdentifier = (parsed.identifier ?? parsed.email ?? "").trim();
  const normalizedEmail = normalizeEmail(rawIdentifier);
  const normalizedPhone = normalizeMobileNumber(rawIdentifier);
  const isPhoneCandidate = MOBILE_REGEX.test(normalizedPhone);

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedEmail }, ...(isPhoneCandidate ? [{ phone: normalizedPhone }] : [])],
    },
    include: {
      role: {
        include: {
          permissions: {
            include: {
              permission: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new AppError("Invalid email/mobile or password.", 401);
  }

  const passwordValid = await verifyPassword(parsed.password, user.passwordHash);
  if (!passwordValid) {
    throw new AppError("Invalid email/mobile or password.", 401);
  }

  if (user.isBlocked) {
    throw new AppError("Your account has been suspended. Contact support.", 403);
  }

  if (!user.role.isActive) {
    throw new AppError("Your assigned role is currently inactive.", 403);
  }

  return user;
}

// POST /api/auth/login — authenticates user by email or mobile and issues HTTP-only cookie
router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const user = await resolveLoginCandidate(req.body);

    const { token } = signAuthToken({
      userId: user.id,
      role: user.role.code,
      tokenVersion: user.tokenVersion,
    });

    setAuthCookie(res, token);

    res.json({
      message: "Signed in successfully.",
      user: serializeAuthUser(user),
    });
  })
);

// POST /api/auth/admin/login — restricted owner/admin login portal (rejects non-ADMIN roles)
router.post(
  "/admin/login",
  asyncHandler(async (req, res) => {
    const user = await resolveLoginCandidate(req.body);
    const permissions = user.role.permissions.map((rp) => rp.permission.key);

    if (user.role.code !== RoleCode.ADMIN || !permissions.includes(PERMISSIONS.ADMIN_ACCESS)) {
      throw new AppError(
        "Forbidden: this portal is restricted to authorized owner/admin accounts.",
        403
      );
    }

    const { token } = signAuthToken({
      userId: user.id,
      role: user.role.code,
      tokenVersion: user.tokenVersion,
    });

    setAuthCookie(res, token);

    res.json({
      message: "Signed in to Owner / Admin portal.",
      user: serializeAuthUser(user),
    });
  })
);

// GET /api/auth/admin/session — verifies active ADMIN session and returns expiry metadata
router.get(
  "/admin/session",
  authenticate,
  requireRole(RoleCode.ADMIN),
  requirePermission(PERMISSIONS.ADMIN_ACCESS),
  asyncHandler(async (req, res) => {
    res.json({
      user: {
        id: req.auth!.userId,
        email: req.auth!.email,
        fullName: req.auth!.fullName,
        phone: req.auth!.phone,
        role: req.auth!.role,
        permissions: req.auth!.permissions,
      },
      session: {
        jti: req.auth!.jti,
        expiresAt: new Date(req.auth!.exp * 1000).toISOString(),
      },
    });
  })
);

// POST /api/auth/admin/logout — revokes current admin token and clears cookie
router.post(
  "/admin/logout",
  authenticate,
  requireRole(RoleCode.ADMIN),
  requirePermission(PERMISSIONS.ADMIN_ACCESS),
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
    res.json({ message: "Admin session signed out successfully." });
  })
);

// POST /api/auth/admin/logout-all — invalidates all active sessions for this admin account
router.post(
  "/admin/logout-all",
  authenticate,
  requireRole(RoleCode.ADMIN),
  requirePermission(PERMISSIONS.ADMIN_ACCESS),
  asyncHandler(async (req, res) => {
    const { userId } = req.auth!;
    await prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });

    clearAuthCookie(res);
    res.json({ message: "All active admin sessions have been invalidated." });
  })
);

// GET /api/auth/session — non-throwing session check so guest loads avoid 401 console errors
router.get(
  "/session",
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    if (!req.auth) {
      res.json({ authenticated: false, user: null });
      return;
    }

    res.json({
      authenticated: true,
      user: {
        id: req.auth.userId,
        email: req.auth.email,
        fullName: req.auth.fullName,
        phone: req.auth.phone,
        role: req.auth.role,
        permissions: req.auth.permissions,
      },
    });
  })
);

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
        phone: req.auth!.phone,
        role: req.auth!.role,
        permissions: req.auth!.permissions,
      },
    });
  })
);

// POST /api/auth/change-password — updates password for signed-in user and rotates tokenVersion
router.post(
  "/change-password",
  authenticate,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body ?? {});

    if (currentPassword === newPassword) {
      throw new AppError("New password must be different from your current password.", 400);
    }

    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      include: { role: true },
    });

    if (!user) {
      throw new AppError("User account not found.", 404);
    }

    const matchesCurrent = await verifyPassword(currentPassword, user.passwordHash);
    if (!matchesCurrent) {
      throw new AppError("Current password is incorrect.", 401);
    }

    const newHash = await hashPassword(newPassword);

    const updatedUser = await prisma.$transaction(async (tx) => {
      await tx.revokedToken.upsert({
        where: { jti: req.auth!.jti },
        update: {},
        create: {
          jti: req.auth!.jti,
          userId: user.id,
          expiresAt: new Date(req.auth!.exp * 1000),
        },
      });

      return tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          tokenVersion: { increment: 1 },
        },
        include: { role: true },
      });
    });

    const { token } = signAuthToken({
      userId: updatedUser.id,
      role: updatedUser.role.code,
      tokenVersion: updatedUser.tokenVersion,
    });

    setAuthCookie(res, token);

    res.json({
      message: "Password changed successfully. Other active sessions have been signed out.",
    });
  })
);

// POST /api/auth/forgot-password — generates time-limited reset token without leaking user existence
router.post(
  "/forgot-password",
  asyncHandler(async (req, res) => {
    const { email } = forgotPasswordSchema.parse(req.body ?? {});

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, isBlocked: true },
    });

    const genericMessage =
      "If an account exists with this email address, password reset instructions have been sent.";

    if (!user || user.isBlocked) {
      res.json({ message: genericMessage });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashResetToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    const isProd = process.env.NODE_ENV === "production";
    res.json({
      message: genericMessage,
      ...(!isProd ? { devResetToken: rawToken, expiresInMinutes: 15 } : {}),
    });
  })
);

// POST /api/auth/reset-password — validates reset token, updates password, invalidates sessions
router.post(
  "/reset-password",
  asyncHandler(async (req, res) => {
    const { token, newPassword } = resetPasswordSchema.parse(req.body ?? {});
    const tokenHash = hashResetToken(token);

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record || record.usedAt !== null || record.expiresAt <= new Date()) {
      throw new AppError(
        "Password reset link is invalid or has expired. Please request a new one.",
        400
      );
    }

    if (record.user.isBlocked) {
      throw new AppError("This account has been suspended. Contact support.", 403);
    }

    const passwordHash = await hashPassword(newPassword);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: now },
      });

      await tx.user.update({
        where: { id: record.userId },
        data: {
          passwordHash,
          tokenVersion: { increment: 1 },
        },
      });
    });

    clearAuthCookie(res);

    res.json({
      message: "Password reset successfully. Please sign in with your new password.",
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
