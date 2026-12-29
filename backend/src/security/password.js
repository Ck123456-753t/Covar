import {
  randomBytes,
  scrypt as nodeScrypt,
  timingSafeEqual
} from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(nodeScrypt);
const SCRYPT_VERSION = "v=1";
const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_SALT_LENGTH = 16;
const SCRYPT_MAX_MEMORY = 64 * 1024 * 1024;

function asBuffer(value) {
  return Buffer.from(value, "base64url");
}

function encode(value) {
  return Buffer.from(value).toString("base64url");
}

function parseScryptHash(encoded) {
  const parts = encoded.split("$");

  if (parts.length !== 7 || parts[0] !== "scrypt" || parts[1] !== SCRYPT_VERSION) {
    return null;
  }

  const parameters = new Map(parts.slice(2, 5).map((part) => part.split("=")));
  const n = Number(parameters.get("N"));
  const r = Number(parameters.get("r"));
  const p = Number(parameters.get("p"));
  const salt = asBuffer(parts[5]);
  const derivedKey = asBuffer(parts[6]);

  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(r) || !Number.isSafeInteger(p)
    || n !== SCRYPT_N || r !== SCRYPT_R || p !== SCRYPT_P
    || salt.length !== SCRYPT_SALT_LENGTH || derivedKey.length !== SCRYPT_KEY_LENGTH) {
    return null;
  }

  return { n, r, p, salt, derivedKey };
}

async function hashWithScrypt(password) {
  const salt = randomBytes(SCRYPT_SALT_LENGTH);
  const derivedKey = await scrypt(password, salt, SCRYPT_KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAX_MEMORY
  });

  return [
    "scrypt",
    SCRYPT_VERSION,
    `N=${SCRYPT_N}`,
    `r=${SCRYPT_R}`,
    `p=${SCRYPT_P}`,
    encode(salt),
    encode(derivedKey)
  ].join("$");
}

async function verifyWithScrypt(password, encoded) {
  const parsed = parseScryptHash(encoded);

  if (!parsed) {
    return false;
  }

  const derivedKey = await scrypt(password, parsed.salt, SCRYPT_KEY_LENGTH, {
    N: parsed.n,
    r: parsed.r,
    p: parsed.p,
    maxmem: SCRYPT_MAX_MEMORY
  });

  return timingSafeEqual(derivedKey, parsed.derivedKey);
}

async function loadArgon2() {
  try {
    const module = await import("argon2");
    return module.default || module;
  } catch {
    throw new Error("COVARA PASSWORD HASHER: argon2id is required but the argon2 package is unavailable");
  }
}

/**
 * Create the password service explicitly. Development defaults to Node's
 * built-in scrypt because native Argon2 is not always available in Termux.
 * Production must explicitly use a working Argon2id adapter.
 */
export async function createPasswordHasher({ algorithm = process.env.PASSWORD_HASHER || "scrypt" } = {}) {
  if (algorithm === "scrypt") {
    if (process.env.NODE_ENV === "production") {
      throw new Error("COVARA PASSWORD HASHER: scrypt is not permitted in production; configure argon2id");
    }

    return {
      algorithm,
      hash: hashWithScrypt,
      verify: verifyWithScrypt
    };
  }

  if (algorithm !== "argon2id") {
    throw new Error("COVARA PASSWORD HASHER: unsupported algorithm");
  }

  const argon2 = await loadArgon2();
  return {
    algorithm,
    hash(password) {
      return argon2.hash(password, {
        type: argon2.argon2id
      });
    },
    verify(encoded, password) {
      return argon2.verify(encoded, password, {
        type: argon2.argon2id
      });
    }
  };
}