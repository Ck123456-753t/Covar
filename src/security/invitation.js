import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const DEFAULT_TOKEN_BYTES = 32;

function assertToken(token) {
  if (typeof token !== "string" || token.length < 32 || token.length > 512) {
    throw new Error("Invitation token must be a non-empty cryptographic token");
  }
}

export function hashInvitationToken(token) {
  assertToken(token);
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function verifyInvitationToken(token, expectedHash) {
  try {
    const actual = Buffer.from(hashInvitationToken(token), "hex");
    const expected = Buffer.from(expectedHash, "hex");

    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function createInvitationToken({ bytes = DEFAULT_TOKEN_BYTES } = {}) {
  if (!Number.isInteger(bytes) || bytes < 32 || bytes > 128) {
    throw new Error("Invitation token byte length must be between 32 and 128");
  }

  const token = randomBytes(bytes).toString("base64url");
  return {
    token,
    tokenHash: hashInvitationToken(token)
  };
}

export function invitationExpiresAt({ ttlMs, now = new Date() }) {
  if (!Number.isInteger(ttlMs) || ttlMs < 60000) {
    throw new Error("Invitation TTL must be at least one minute");
  }

  const start = now instanceof Date ? now.getTime() : Number.NaN;
  if (!Number.isFinite(start)) {
    throw new Error("Invitation expiration requires a valid date");
  }

  return new Date(start + ttlMs);
}

export function isInvitationRedeemable({
  status,
  expiresAt,
  redeemedAt = null,
  revokedAt = null,
  now = new Date()
}) {
  if (status !== "pending" || redeemedAt || revokedAt || !(expiresAt instanceof Date)) {
    return false;
  }

  return expiresAt.getTime() > now.getTime();
}