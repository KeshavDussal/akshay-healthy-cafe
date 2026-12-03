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
        "PostgreSQL database is unreachable. Start Docker/PostgreSQL and run db:push + db:seed.",
    });
    return;
  }

  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    (err.code === "P1001" || err.code === "P2021")
  ) {
    res.status(503).json({
      error:
        err.code === "P2021"
          ? "Database tables are not created yet. Run npm run db:push && npm run db:seed."
          : "PostgreSQL database is unreachable. Start Docker/PostgreSQL first.",
    });
    return;
  }

  console.error("Unhandled API error:", err);
  res.status(500).json({ error: "Internal server error" });
}
