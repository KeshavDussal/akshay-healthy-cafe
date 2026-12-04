import type { RoleCode } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { getAuthCookieName, verifyAuthToken } from "../lib/jwt.js";
import {
  hasAllPermissions,
  hasAnyRole,
  permissionKeySchema,
  type PermissionKey,
} from "../lib/permissions.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "./errorHandler.js";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: RoleCode;
  permissions: string[];
  jti: string;
  exp: number;
}

declare module "express-serve-static-core" {
  interface Request {
    auth?: AuthenticatedContext;
  }
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[getAuthCookieName()];
  if (typeof cookieToken === "string" && cookieToken.trim()) {
    return cookieToken.trim();
  }

  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const bearer = authHeader.slice("Bearer ".length).trim();
    if (bearer) return bearer;
  }

  return null;
}

async function resolveAuthenticatedUser(token: string): Promise<AuthenticatedContext> {
  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch {
    throw new AppError("Invalid or expired authentication token.", 401);
  }

  const revoked = await prisma.revokedToken.findUnique({
    where: { jti: payload.jti },
    select: { jti: true },
  });

  if (revoked) {
    throw new AppError("Authentication token has been revoked.", 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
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
    throw new AppError("User account not found.", 401);
  }

  if (user.isBlocked) {
    throw new AppError("Your account has been suspended. Contact support.", 403);
  }

  if (!user.role.isActive) {
    throw new AppError("Your assigned role is currently inactive.", 403);
  }

  if (user.tokenVersion !== payload.tokenVersion) {
    throw new AppError("Session invalidated. Please sign in again.", 401);
  }

  const permissions = user.role.permissions.map((rp) => rp.permission.key);

  return {
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone ?? null,
    role: user.role.code,
    permissions,
    jti: payload.jti,
    exp: payload.exp,
  };
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new AppError("Authentication required.", 401);
    }

    req.auth = await resolveAuthenticatedUser(token);
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    req.auth = await resolveAuthenticatedUser(token);
  } catch {
    req.auth = undefined;
  }
  next();
}

export function requireRole(...allowedRoles: RoleCode[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError("Authentication required.", 401));
      return;
    }

    if (!hasAnyRole(req.auth.role, allowedRoles)) {
      next(new AppError("Forbidden: insufficient role privileges.", 403));
      return;
    }

    next();
  };
}

export function requirePermission(...requiredPermissions: PermissionKey[]) {
  // Validate declared permissions at middleware construction time
  for (const perm of requiredPermissions) {
    permissionKeySchema.parse(perm);
  }

  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError("Authentication required.", 401));
      return;
    }

    if (!hasAllPermissions(req.auth.permissions, requiredPermissions)) {
      next(new AppError("Forbidden: missing required permission.", 403));
      return;
    }

    next();
  };
}
