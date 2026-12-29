import { z } from "zod";

const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5001),
  MONGODB_URI: z.preprocess((value) => value === "" ? undefined : value, z.string().trim().min(1).optional()),
  MONGODB_DB_NAME: z.string().trim().min(1).default("Covar"),
  MONGODB_SELECTION_TIMEOUT_MS: z.coerce.number().int().min(100).max(60000).default(3000),
  SESSION_SECRET: z.preprocess((value) => value === "" ? undefined : value, z.string().min(32).optional()),
  SESSION_MAX_AGE: z.coerce.number().int().min(60000).default(43200000),
  SESSION_COOKIE_NAME: z.string().trim().min(1).default("covara.sid"),
  CLIENT_ORIGIN: z.string().trim().min(1).optional(),
  PASSWORD_HASHER: z.enum(["argon2id", "scrypt"]).optional(),
  TRUST_PROXY: z.coerce.boolean().default(false)
});

function configurationError(issues) {
  const details = issues.map(({ path, message }) => `${path.join(".") || "configuration"}: ${message}`);
  return new Error(`COVARA CONFIGURATION INVALID: ${details.join("; ")}`);
}

/**
 * Parse runtime configuration without logging secret values. Production has
 * stricter requirements so an insecure development fallback cannot be deployed
 * accidentally.
 */
export function getConfig(source = process.env) {
  const parsed = environmentSchema.safeParse(source);

  if (!parsed.success) {
    throw configurationError(parsed.error.issues);
  }

  const config = parsed.data;
  const passwordHasher = config.PASSWORD_HASHER || (config.NODE_ENV === "production" ? "argon2id" : "scrypt");
  const issues = [];

  if (config.NODE_ENV === "production") {
    if (!config.MONGODB_URI) {
      issues.push({ path: ["MONGODB_URI"], message: "is required in production" });
    }
    if (!config.SESSION_SECRET) {
      issues.push({ path: ["SESSION_SECRET"], message: "is required in production" });
    }
    if (!config.CLIENT_ORIGIN) {
      issues.push({ path: ["CLIENT_ORIGIN"], message: "is required in production" });
    }
    if (passwordHasher !== "argon2id") {
      issues.push({ path: ["PASSWORD_HASHER"], message: "must be argon2id in production" });
    }
  }

  if (issues.length > 0) {
    throw configurationError(issues);
  }

  return {
    nodeEnv: config.NODE_ENV,
    port: config.PORT,
    mongodbUri: config.MONGODB_URI,
    mongodbDbName: config.MONGODB_DB_NAME,
    mongodbSelectionTimeoutMs: config.MONGODB_SELECTION_TIMEOUT_MS,
    sessionSecret: config.SESSION_SECRET,
    sessionMaxAge: config.SESSION_MAX_AGE,
    sessionCookieName: config.SESSION_COOKIE_NAME,
    clientOrigins: config.CLIENT_ORIGIN
      ? config.CLIENT_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean)
      : [],
    passwordHasher,
    trustProxy: config.TRUST_PROXY
  };
}