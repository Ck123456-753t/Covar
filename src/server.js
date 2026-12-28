import "dotenv/config";

import { createServer } from "node:http";

import { createApp } from "./app.js";
import { getConfig } from "./config/env.js";
import {
  connectDatabase,
  disconnectDatabase
} from "./config/database.js";

const app = createApp();
const server = createServer(app);
const config = getConfig();

async function startServer() {
  try {
    await connectDatabase();

    server.listen(config.port, "0.0.0.0", () => {
      console.log("--------------------------------");
      console.log("COVARA BACKEND STARTED");
      console.log(`PORT: ${config.port}`);
      console.log(`HEALTH: /api/v1/health`);
      console.log(`READINESS: /api/v1/health/ready`);
      console.log("--------------------------------");
    });
  } catch (error) {
    console.error("COVARA STARTUP FAILED:", error.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`COVARA SHUTDOWN: ${signal}`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

startServer();
