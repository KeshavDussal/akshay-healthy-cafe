import "./env.js";
import type { Server } from "node:http";
import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./lib/prisma.js";

const port = Number(process.env.PORT ?? 4000);
const app = createApp();

let server: Server | null = null;
let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\nReceived ${signal}. Closing HTTP server and database connections...`);

  try {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await disconnectDatabase();
    console.log("Graceful shutdown complete.");
    process.exit(0);
  } catch (error) {
    console.error("Error during graceful shutdown:", error);
    process.exit(1);
  }
}

async function bootstrap(): Promise<void> {
  try {
    await connectDatabase();
    console.log("Connected to PostgreSQL database.");
  } catch (error) {
    console.error(
      "Failed to connect to PostgreSQL on startup:",
      error instanceof Error ? error.message : error
    );
    process.exit(1);
  }

  server = app.listen(port, "0.0.0.0", () => {
    console.log(`Akshav Healthy Cafe API listening on http://127.0.0.1:${port}`);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

void bootstrap();
