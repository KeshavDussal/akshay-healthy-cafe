import { Router } from "express";
import { checkDatabaseHealth } from "../lib/prisma.js";

const router = Router();

router.get("/", async (_req, res) => {
  const health = await checkDatabaseHealth();

  if (!health.connected) {
    res.status(503).json({
      status: "degraded",
      service: "akshav-cafe-api",
      database: "disconnected",
      latencyMs: health.latencyMs,
      message: health.error ?? "Database unavailable",
      timestamp: new Date().toISOString(),
    });
    return;
  }

  res.json({
    status: "ok",
    service: "akshav-cafe-api",
    database: "connected",
    latencyMs: health.latencyMs,
    timestamp: new Date().toISOString(),
  });
});

export default router;
