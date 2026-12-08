/**
 * Cryptographic key generation, SHA-256 hashing, and constant-time comparison helpers.
 * Raw family/device keys are never persisted; only SHA-256 hex digests live in Postgres.
 */
import crypto from "node:crypto";

/** Generates a 32-byte cryptographically random secret encoded as base64url. */
export function newKey(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/** Computes the lowercase SHA-256 hex digest of a secret or pairing code. */
export function hashKey(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

/** Compares two UTF-8 strings in constant time when lengths match. */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
