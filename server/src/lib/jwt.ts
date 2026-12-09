import crypto from "node:crypto";
import type { RoleCode } from "@prisma/client";
import type { CookieOptions, Response } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";

export interface AuthTokenPayload {
  sub: string;
  role: RoleCode;
  tokenVersion: number;
  jti: string;
}

export interface VerifiedAuthToken extends AuthTokenPayload {
  iat: number;
  exp: number;
}

const DEFAULT_DEV_SECRET = "akshav-dev-secret-change-in-production-32chars";

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET environment variable must be set in production.");
    }
    return DEFAULT_DEV_SECRET;
  }
  return secret;
}

export function getAuthCookieName(): string {
  return process.env.AUTH_COOKIE_NAME ?? "akshav_token";
}

export function getAuthCookieOptions(maxAgeMs?: number): CookieOptions {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    ...(maxAgeMs !== undefined ? { maxAge: maxAgeMs } : {}),
  };
}

export function signAuthToken(input: {
  userId: string;
  role: RoleCode;
  tokenVersion: number;
  expiresIn?: SignOptions["expiresIn"];
}): { token: string; jti: string } {
  const jti = crypto.randomUUID();
  const payload: AuthTokenPayload = {
    sub: input.userId,
    role: input.role,
    tokenVersion: input.tokenVersion,
    jti,
  };

  const expiresIn =
    input.expiresIn ?? (process.env.JWT_EXPIRES_IN as SignOptions["expiresIn"]) ?? "7d";

  const token = jwt.sign(payload, getJwtSecret(), {
    expiresIn,
    algorithm: "HS256",
  });

  return { token, jti };
}

export function verifyAuthToken(token: string): VerifiedAuthToken {
  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
  });

  if (
    typeof decoded !== "object" ||
    decoded === null ||
    typeof decoded.sub !== "string" ||
    typeof decoded.role !== "string" ||
    typeof decoded.tokenVersion !== "number" ||
    typeof decoded.jti !== "string"
  ) {
    throw new Error("Invalid authentication token payload.");
  }

  return decoded as VerifiedAuthToken;
}

export function setAuthCookie(res: Response, token: string): void {
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  res.cookie(getAuthCookieName(), token, getAuthCookieOptions(sevenDaysMs));
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(getAuthCookieName(), getAuthCookieOptions());
}
