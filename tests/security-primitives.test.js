import test from "node:test";
import assert from "node:assert/strict";

import { getConfig } from "../src/config/env.js";
import {
  createInvitationToken,
  hashInvitationToken,
  invitationExpiresAt,
  isInvitationRedeemable,
  verifyInvitationToken
} from "../src/security/invitation.js";
import { createPasswordHasher } from "../src/security/password.js";

test("development configuration defaults to scrypt without requiring MongoDB", () => {
  const config = getConfig({ NODE_ENV: "test" });

  assert.equal(config.nodeEnv, "test");
  assert.equal(config.passwordHasher, "scrypt");
  assert.equal(config.mongodbUri, undefined);
});

test("production configuration rejects insecure or incomplete settings", () => {
  assert.throws(
    () => getConfig({ NODE_ENV: "production", PASSWORD_HASHER: "scrypt" }),
    /MONGODB_URI.*required.*SESSION_SECRET.*required.*CLIENT_ORIGIN.*required.*argon2id/i
  );
});

test("scrypt password hashes verify and never equal the plaintext", async () => {
  const hasher = await createPasswordHasher({ algorithm: "scrypt" });
  const password = "correct horse battery staple";
  const encoded = await hasher.hash(password);

  assert.match(encoded, /^scrypt\$v=1\$N=32768\$r=8\$p=1\$/);
  assert.notEqual(encoded, password);
  assert.equal(await hasher.verify(password, encoded), true);
  assert.equal(await hasher.verify("wrong password", encoded), false);
  assert.equal(await hasher.verify(password, "not-a-valid-hash"), false);
});

test("production cannot silently use the development scrypt hasher", async () => {
  const previousEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";

  try {
    await assert.rejects(
      () => createPasswordHasher({ algorithm: "scrypt" }),
      /scrypt is not permitted in production/i
    );
  } finally {
    if (previousEnvironment === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousEnvironment;
    }
  }
});

test("invitation tokens are random, hashed, and verified in constant-time code", () => {
  const first = createInvitationToken();
  const second = createInvitationToken();

  assert.notEqual(first.token, second.token);
  assert.equal(first.tokenHash, hashInvitationToken(first.token));
  assert.equal(first.tokenHash.length, 64);
  assert.equal(verifyInvitationToken(first.token, first.tokenHash), true);
  assert.equal(verifyInvitationToken(second.token, first.tokenHash), false);
  assert.equal(verifyInvitationToken(first.token, "invalid"), false);
});

test("invitation redemption requires pending, unexpired, unused, unrevoked state", () => {
  const now = new Date("2026-12-29T00:00:00.000Z");
  const expiresAt = invitationExpiresAt({ ttlMs: 60 * 60 * 1000, now });

  assert.equal(isInvitationRedeemable({ status: "pending", expiresAt, now }), true);
  assert.equal(isInvitationRedeemable({ status: "redeemed", expiresAt, now }), false);
  assert.equal(isInvitationRedeemable({ status: "pending", expiresAt, redeemedAt: now, now }), false);
  assert.equal(isInvitationRedeemable({ status: "pending", expiresAt, revokedAt: now, now }), false);
  assert.equal(isInvitationRedeemable({
    status: "pending",
    expiresAt: new Date(now.getTime() - 1),
    now
  }), false);
});