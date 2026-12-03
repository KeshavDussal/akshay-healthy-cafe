import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

export class AppError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.name = "AppError";
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function handlePrismaKnownError(err: Prisma.PrismaClientKnownRequestError, res: Response): boolean {
  switch (err.code) {
    case "P2002": {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(", ") : "field";
      res.status(409).json({
        error: `A record with this ${target} already exists.`,
      });
      return true;
    }
    case "P2003":
      res.status(400).json({
        error: "Invalid relationship reference provided.",
      });
      return true;
    case "P2025":
      res.status(404).json({
        error: "Requested record was not found.",
      });
      return true;
    case "P1001":
      res.status(503).json({
        error: "PostgreSQL database is unreachable. Start PostgreSQL first.",
      });
      return true;
    case "P2021":
      res.status(503).json({
        error: "Database tables are missing. Run Prisma migrations and seed.",
      });
      return true;
    default:
      return false;
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Validation failed",
      details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    res.status(503).json({
      error:
        "PostgreSQL database is unreachable. Check DATABASE_URL and ensure Postgres is running.",
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    res.status(400).json({
      error: "Invalid database query payload.",
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (handlePrismaKnownError(err, res)) return;
  }

  console.error("Unhandled API error:", err);
  res.status(500).json({ error: "Internal server error" });
}
