import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RoleCode } from "@prisma/client";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { PERMISSIONS } from "./lib/permissions.js";
import { authenticate, requirePermission, requireRole } from "./middleware/auth.js";
import { errorHandler } from "./middleware/errorHandler.js";
import adminRouter from "./routes/admin.js";
import authRouter from "./routes/auth.js";
import cartRouter from "./routes/cart.js";
import checkoutRouter from "./routes/checkout.js";
import customerRouter from "./routes/customer.js";
import healthRouter from "./routes/health.js";
import loyaltyRouter from "./routes/loyalty.js";
import notificationsRouter from "./routes/notifications.js";
import ordersRouter from "./routes/orders.js";
import partyOrdersRouter from "./routes/partyOrders.js";
import storefrontRouter from "./routes/storefront.js";
import subscriptionsRouter from "./routes/subscriptions.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  // Trust reverse proxy headers (Hostinger / Nginx / Render / Railway)
  app.set("trust proxy", 1);

  const clientOrigin = process.env.CLIENT_ORIGIN ?? "http://localhost:5173,http://127.0.0.1:5173";

  const allowedOrigins = new Set(
    clientOrigin
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          "img-src": ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
          "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
        },
      },
    })
  );
  app.use(
    cors((req, callback) => {
      const origin = req.header("origin");
      if (!origin) {
        callback(null, { origin: true, credentials: true });
        return;
      }

      if (allowedOrigins.has(origin)) {
        callback(null, { origin: true, credentials: true });
        return;
      }

      // Allow same-origin requests through reverse proxies / temporary public tunnels
      const forwardedHost = req.header("x-forwarded-host") || req.header("host");
      if (
        forwardedHost &&
        (origin === `https://${forwardedHost}` || origin === `http://${forwardedHost}`)
      ) {
        callback(null, { origin: true, credentials: true });
        return;
      }

      callback(null, { origin: false, credentials: true });
    })
  );
  app.use(express.json({ limit: "8mb" }));
  app.use(cookieParser());

  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/cart", cartRouter);
  app.use("/api/subscriptions", subscriptionsRouter);
  app.use("/api/party-orders", partyOrdersRouter);
  app.use(
    "/api/checkout",
    authenticate,
    requireRole(RoleCode.CUSTOMER, RoleCode.ADMIN),
    checkoutRouter
  );
  app.use(
    "/api/orders",
    authenticate,
    requireRole(RoleCode.CUSTOMER, RoleCode.ADMIN),
    ordersRouter
  );
  app.use(
    "/api/customer",
    authenticate,
    requireRole(RoleCode.CUSTOMER, RoleCode.ADMIN),
    customerRouter
  );
  app.use("/api/loyalty", loyaltyRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use(
    "/api/admin",
    authenticate,
    requireRole(RoleCode.ADMIN),
    requirePermission(PERMISSIONS.ADMIN_ACCESS),
    adminRouter
  );
  app.use("/api", storefrontRouter);

  // Optional single-server static frontend serving (useful when migrating to Hostinger VPS)
  if (process.env.SERVE_CLIENT === "false") {
    const clientDistPath = path.resolve(__dirname, "../../client/dist");
    if (fs.existsSync(clientDistPath)) {
      app.use(express.static(clientDistPath));
      app.get("/{*splat}", (req, res, next) => {
        if (req.path.startsWith("/api")) {
          next();
          return;
        }
        res.sendFile(path.join(clientDistPath, "index.html"));
      });
    }
  }

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found" });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  app.use(errorHandler);

  return app;
}
