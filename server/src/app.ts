import cors from "cors";
import express from "express";
import helmet from "helmet";
import { errorHandler } from "./middleware/errorHandler.js";
import healthRouter from "./routes/health.js";
import storefrontRouter from "./routes/storefront.js";

export function createApp() {
  const app = express();

  const clientOrigin =
    process.env.CLIENT_ORIGIN ?? "http://localhost:5173,http://127.0.0.1:5173";

  app.use(helmet());
  app.use(
    cors({
      origin: clientOrigin.split(",").map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json());

  app.use("/api/health", healthRouter);
  app.use("/api", storefrontRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "API route not found" });
  });

  app.use(errorHandler);

  return app;
}
