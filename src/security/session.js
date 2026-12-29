import { createHash, randomBytes } from "node:crypto";

import { Session } from "../models/Session.js";

export function hashSessionId(sessionId) {
  return createHash("sha256").update(sessionId, "utf8").digest("hex");
}

export function createCsrfToken() {
  return randomBytes(32).toString("base64url");
}

export async function persistSession({ req, userId, deviceId = null, maxAge }) {
  return Session.create({
    userId,
    deviceId,
    sessionIdHash: hashSessionId(req.sessionID),
    expiresAt: new Date(Date.now() + maxAge),
    userAgent: req.get("user-agent")?.slice(0, 512) || null,
    ipHash: req.ip ? hashSessionId(req.ip) : null
  });
}

export function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => error ? reject(error) : resolve());
  });
}

export function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => error ? reject(error) : resolve());
  });
}

export function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((error) => error ? reject(error) : resolve());
  });
}

export async function revokeSession(req) {
  if (!req.sessionID) return;
  await Session.updateOne(
    { sessionIdHash: hashSessionId(req.sessionID), revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export async function revokeUserSessions(userId) {
  await Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}