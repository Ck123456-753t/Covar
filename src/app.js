import express from "express";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";

import { databaseStatus } from "./config/database.js";

const API_PREFIX = "/api/v1";

function allowedOrigins() {
  return (process.env.CLIENT_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Build the HTTP application without opening network or database connections.
 * This keeps route tests deterministic and lets the frontend work while the
 * optional development database is unavailable.
 */
export function createApp({ getDatabaseStatus = databaseStatus } = {}) {
  const app = express();
  const origins = allowedOrigins();

  app.disable("x-powered-by");
  app.set("json replacer", (_key, value) => value);

  if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("CORS_ORIGIN_NOT_ALLOWED"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token"]
  }));
  app.use(express.json({
    limit: "32kb",
    strict: true
  }));
  app.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false
  }));

  app.get(`${API_PREFIX}/health/live`, (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.status(200).json({
      application: "COVARA",
      status: "alive",
      timestamp: new Date().toISOString()
    });
  });

  app.get(`${API_PREFIX}/health/ready`, (_req, res) => {
    const database = getDatabaseStatus();
    const ready = database === "connected";

    res.set("Cache-Control", "no-store");
    res.status(ready ? 200 : 503).json({
      application: "COVARA",
      status: ready ? "ready" : "not_ready",
      database,
      timestamp: new Date().toISOString()
    });
  });

  app.get(`${API_PREFIX}/health`, (_req, res) => {
    const database = getDatabaseStatus();
    const operational = database === "connected";

    res.set("Cache-Control", "no-store");
    res.status(200).json({
      application: "COVARA",
      status: operational ? "operational" : "degraded",
      database,
      encryption: "not_yet_implemented",
      timestamp: new Date().toISOString()
    });
  });

  app.use((_req, res) => {
    res.status(404).json({
      error: "RESOURCE_NOT_FOUND"
    });
  });

  app.use((error, _req, res, _next) => {
    if (res.headersSent) {
      return;
    }

    const status = error.message === "CORS_ORIGIN_NOT_ALLOWED" ? 403 : 500;
    res.status(status).json({
      error: status === 403 ? "CORS_ORIGIN_NOT_ALLOWED" : "INTERNAL_SERVER_ERROR"
    });
  });

  return app;
}