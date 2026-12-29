import "dotenv/config";

import { createServer } from "node:http";

import { getConfig } from "./config/env.js";
import {
  connectDatabase,
  databaseStatus,
  disconnectDatabase
} from "./config/database.js";
import { attachSocketServer } from "./socket/index.js";

const config = getConfig();
let server;

async function startServer() {
  try {
    await connectDatabase();
    const { createApp } = await import("./app.js");
    const app = createApp({ config });
    server = createServer(app);
    attachSocketServer(server, { config, getDatabaseStatus: databaseStatus });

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
  if (!server) {
    await disconnectDatabase();
    process.exit(0);
  }
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

startServer();
