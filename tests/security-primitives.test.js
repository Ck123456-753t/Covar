import test from "node:test";
import assert from "node:assert/strict";

import { getConfig } from "../src/config/env.js";
import { createPasswordHasher } from "../src/security/password.js";
import { hashSessionId } from "../src/security/session.js";
import { normalizeEmail, normalizeName, normalizePhone } from "../src/utils/normalize.js";
import { messageSchema, registrationSchema } from "../src/utils/validation.js";

test("development configuration defaults to open registration, scrypt, and the Covar database name", () => {
  const config = getConfig({ NODE_ENV: "test" });
  assert.equal(config.nodeEnv, "test");
  assert.equal(config.passwordHasher, "scrypt");
  assert.equal(config.mongodbUri, undefined);
  assert.equal(config.mongodbDbName, "Covar");
  assert.equal(config.sessionCookieName, "covara.sid");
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
    await assert.rejects(() => createPasswordHasher({ algorithm: "scrypt" }), /scrypt is not permitted in production/i);
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  }
});

test("registration is open and has no invitation field", () => {
  const result = registrationSchema.safeParse({
    firstName: "Ada", lastName: "Lovelace", email: " ADA@example.com ",
    phoneCountryCode: "+254", phoneNumber: "0712345678",
    password: "a secure passphrase 123", confirmPassword: "a secure passphrase 123"
  });
  assert.equal(result.success, true);
  if (result.success) assert.equal(Object.hasOwn(result.data, "invitationCode"), false);
  assert.equal(registrationSchema.safeParse({ invitationCode: "anything" }).success, false);
});

test("normalization creates canonical email and E.164 phone values", () => {
  assert.equal(normalizeEmail(" Ada@Example.COM "), "ada@example.com");
  assert.equal(normalizeName("  Ada   Lovelace "), "Ada Lovelace");
  assert.equal(normalizePhone("+254", "0712 345 678"), "+254712345678");
  assert.equal(normalizePhone("+1", "4155552671"), "+14155552671");
  assert.equal(normalizePhone("+254", "invalid"), null);
});

test("session identifiers are stored as one-way hashes", () => {
  const sessionId = "a-session-id-that-is-never-persisted-directly";
  const hash = hashSessionId(sessionId);
  assert.equal(hash.length, 64);
  assert.notEqual(hash, sessionId);
  assert.equal(hashSessionId(sessionId), hash);
});

test("message validation requires ciphertext and protocol metadata", () => {
  const valid = messageSchema.safeParse({ ciphertext: "encrypted payload", nonce: "nonce", protocolMetadata: { version: 1 }, kind: "text" });
  assert.equal(valid.success, true);
  assert.equal(messageSchema.safeParse({ text: "plaintext" }).success, false);
});