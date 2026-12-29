import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import { User } from "../models/User.js";
import { UserSettings } from "../models/UserSettings.js";
import { SecurityEvent } from "../models/SecurityEvent.js";
import { createPasswordHasher } from "../security/password.js";
import { createCsrfToken, destroySession, persistSession, regenerateSession, revokeSession, revokeUserSessions, saveSession } from "../security/session.js";
import { requireAuth, requireDatabase } from "../middleware/auth.js";
import { ApiError, asyncHandler, safeUser } from "../utils/errors.js";
import { normalizeEmail, normalizeName, normalizePhone } from "../utils/normalize.js";
import { loginSchema, parseBody, recoverySchema, registrationSchema } from "../utils/validation.js";

function authRateLimit() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "AUTH_RATE_LIMITED", message: "Too many authentication attempts. Try again later." }
  });
}

function duplicateError(error) {
  if (error?.code !== 11000) return error;
  const field = Object.keys(error.keyPattern || {})[0];
  return new ApiError(409, field === "email" ? "EMAIL_ALREADY_REGISTERED" : "PHONE_ALREADY_REGISTERED",
    field === "email" ? "An account already uses this email address." : "An account already uses this phone number.");
}

export function createAuthRouter({ getDatabaseStatus, config }) {
  const router = Router();
  router.use(requireDatabase(getDatabaseStatus));

  router.post("/register", authRateLimit(), asyncHandler(async (req, res) => {
    const data = parseBody(registrationSchema, req.body);
    const phone = normalizePhone(data.phoneCountryCode, data.phoneNumber);
    if (!phone) throw new ApiError(400, "INVALID_PHONE", "Enter a valid international phone number.");
    const firstName = normalizeName(data.firstName);
    const lastName = normalizeName(data.lastName);
    const email = normalizeEmail(data.email);
    const hasher = await createPasswordHasher({ algorithm: config.passwordHasher });
    const passwordHash = await hasher.hash(data.password);

    let user;
    try {
      user = await User.create({
        firstName,
        lastName,
        displayName: `${firstName} ${lastName}`,
        email,
        phone,
        passwordHash
      });
      await UserSettings.create({ userId: user._id });
    } catch (error) {
      throw duplicateError(error);
    }

    await regenerateSession(req);
    req.session.userId = user._id.toString();
    req.session.csrfToken = createCsrfToken();
    await persistSession({ req, userId: user._id, maxAge: config.sessionMaxAge });
    await saveSession(req);
    res.status(201).json({ user: safeUser(user), csrfToken: req.session.csrfToken, message: "Welcome to COVARA." });
  }));

  router.post("/login", authRateLimit(), asyncHandler(async (req, res) => {
    const data = parseBody(loginSchema, req.body);
    const email = normalizeEmail(data.email);
    const user = await User.findOne({ email }).select("+passwordHash");
    const hasher = await createPasswordHasher({ algorithm: config.passwordHasher });
    const valid = user && user.status === "active" && await hasher.verify(user.passwordHash, data.password);
    if (!valid) throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");

    await regenerateSession(req);
    req.session.userId = user._id.toString();
    req.session.csrfToken = createCsrfToken();
    await persistSession({ req, userId: user._id, maxAge: config.sessionMaxAge });
    await User.updateOne({ _id: user._id }, { $set: { lastSeenAt: new Date() } });
    await saveSession(req);
    res.json({ user: safeUser(user), csrfToken: req.session.csrfToken, message: "Welcome back." });
  }));

  router.post("/recovery", authRateLimit(), asyncHandler(async (req, res) => {
    const data = parseBody(recoverySchema, req.body);
    await SecurityEvent.create({ type: "account_recovery_requested", metadata: { email: normalizeEmail(data.email) } });
    res.status(202).json({ message: "If an account matches, recovery instructions will be sent through a configured recovery channel." });
  }));

  router.get("/me", requireAuth, asyncHandler(async (req, res) => {
    const settings = await UserSettings.findOne({ userId: req.auth.userId }).lean();
    res.set("Cache-Control", "no-store").json({ user: safeUser(req.auth.user), settings });
  }));

  router.post("/logout", requireAuth, asyncHandler(async (req, res) => {
    await revokeSession(req);
    await destroySession(req);
    res.clearCookie(config.sessionCookieName, { httpOnly: true, sameSite: config.nodeEnv === "production" ? "none" : "lax", secure: config.nodeEnv === "production" });
    res.status(204).end();
  }));

  router.post("/logout-all", requireAuth, asyncHandler(async (req, res) => {
    await revokeUserSessions(req.auth.userId);
    await destroySession(req);
    res.clearCookie(config.sessionCookieName, { httpOnly: true, sameSite: config.nodeEnv === "production" ? "none" : "lax", secure: config.nodeEnv === "production" });
    res.status(204).end();
  }));

  return router;
}