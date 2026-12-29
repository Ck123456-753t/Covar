import express from "express";
import { randomBytes } from "node:crypto";
import session from "express-session";
import helmet from "helmet";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import MongoStore from "connect-mongo";

import { databaseStatus } from "./config/database.js";
import { getConfig } from "./config/env.js";
import { createAuthRouter } from "./routes/auth.js";
import { createUsersRouter } from "./routes/users.js";
import { createPrivacyRouter } from "./routes/privacy.js";
import { createDevicesRouter } from "./routes/devices.js";
import { createContactsRouter } from "./routes/contacts.js";
import { createConversationsRouter } from "./routes/conversations.js";
import { createGroupsRouter } from "./routes/groups.js";
import { createAttachmentsRouter } from "./routes/attachments.js";
import { createNotificationsRouter } from "./routes/notifications.js";
import { createAdminRouter } from "./routes/admin.js";
import { createMessagesRouter } from "./routes/messages.js";
import { csrfProtection } from "./middleware/auth.js";

const API_PREFIX = "/api/v1";
const DEPLOYED_FRONTEND_ORIGIN = "https://covar-mobile.vercel.app";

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
export function createApp({ getDatabaseStatus = databaseStatus, config = getConfig(), enableRateLimit = true } = {}) {
  const app = express();
  const origins = [...new Set([
    DEPLOYED_FRONTEND_ORIGIN,
    ...config.clientOrigins,
    ...allowedOrigins()
  ])];

  app.disable("x-powered-by");
  app.set("json replacer", (_key, value) => value);

  if (config.trustProxy || config.nodeEnv === "production") {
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
  const sessionOptions = {
    name: config.sessionCookieName,
    secret: config.sessionSecret || "development-only-session-secret-change-me-please",
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: config.nodeEnv === "production" ? "none" : "lax",
      secure: config.nodeEnv === "production",
      maxAge: config.sessionMaxAge
    }
  };
  if (config.mongodbUri && getDatabaseStatus() === "connected") {
    sessionOptions.store = MongoStore.create({ mongoUrl: config.mongodbUri, dbName: config.mongodbDbName });
  } else if (config.nodeEnv === "production") {
    throw new Error("COVARA CONFIGURATION INVALID: production requires a connected MongoDB session store");
  }
  app.use(session(sessionOptions));
  app.use(csrfProtection);
  if (enableRateLimit) {
    app.use(rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 100,
      standardHeaders: true,
      legacyHeaders: false
    }));
  }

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

  app.get(`${API_PREFIX}/auth/csrf`, (req, res) => {
    if (!req.session.csrfToken) {
      req.session.csrfToken = randomBytes(32).toString("base64url");
    }
    req.session.save(() => res.set("Cache-Control", "no-store").json({ csrfToken: req.session.csrfToken }));
  });

  app.use(`${API_PREFIX}/auth`, createAuthRouter({ getDatabaseStatus, config }));
  app.use(`${API_PREFIX}/users`, createUsersRouter());
  app.use(`${API_PREFIX}/privacy`, createPrivacyRouter());
  app.use(`${API_PREFIX}/devices`, createDevicesRouter());
  app.use(`${API_PREFIX}/contacts`, createContactsRouter());
  app.use(`${API_PREFIX}/conversations`, createConversationsRouter());
  app.use(`${API_PREFIX}/messages`, createMessagesRouter());
  app.use(`${API_PREFIX}/groups`, createGroupsRouter());
  app.use(`${API_PREFIX}/attachments`, createAttachmentsRouter());
  app.use(`${API_PREFIX}/notifications`, createNotificationsRouter());
  app.use(`${API_PREFIX}/admin`, createAdminRouter());

  app.use((_req, res) => {
    res.status(404).json({
      error: "RESOURCE_NOT_FOUND"
    });
  });

  app.use((error, _req, res, _next) => {
    if (res.headersSent) {
      return;
    }

    const status = error.message === "CORS_ORIGIN_NOT_ALLOWED" ? 403 : error.status || 500;
    if (status >= 500 && config.nodeEnv !== "production") console.error("COVARA REQUEST ERROR:", error.message);
    res.status(status).json({
      error: error.code || (status === 403 ? "CORS_ORIGIN_NOT_ALLOWED" : "INTERNAL_SERVER_ERROR"),
      ...(error.details ? { details: error.details } : {}),
      ...(config.nodeEnv === "production" ? {} : { message: error.message })
    });
  });

  return app;
}