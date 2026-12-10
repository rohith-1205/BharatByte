/**
 * Family login secrets: scrypt password hashing, password rules, email cleanup and
 * one-time recovery codes ("mango-river-lamp-tiger-42", stored only as SHA-256).
 * Uses node:crypto only (scrypt + timingSafeEqual); no extra packages.
 */
import crypto from "node:crypto";
import { hashKey, safeEqual } from "@/lib/security/keys";
import { WORDS } from "@/lib/security/wordlist";

// scrypt cost settings (N=16384, r=8, p=1) and a 64-byte derived key.
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

/** Runs scrypt as a promise. */
function scryptAsync(
  password: string,
  salt: Buffer,
  n: number,
  r: number,
  p: number
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      KEY_LENGTH,
      { N: n, r, p, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key))
    );
  });
}

/** Hashes a password as "scrypt$16384$8$1$<salt b64>$<hash b64>" with a random 16-byte salt. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return [
    "scrypt",
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString("base64"),
    hash.toString("base64"),
  ].join("$");
}

/** Checks a password against a stored hash in constant time. Bad formats return false. */
export async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const [, nText, rText, pText, saltB64, hashB64] = parts;
  const n = Number(nText);
  const r = Number(rText);
  const p = Number(pText);
  if (![n, r, p].every((v) => Number.isInteger(v) && v > 0)) return false;

  const expected = Buffer.from(hashB64, "base64");
  if (expected.length !== KEY_LENGTH) return false;

  try {
    const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"), n, r, p);
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false; // e.g. stored cost settings too large for this server
  }
}

// A fixed hash used when the email is unknown, so "no such email" takes as long as "wrong password".
let dummyHashPromise: Promise<string> | null = null;

/** Spends the same scrypt time as a real check, then returns false. */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHashPromise ??= hashPassword("bharatbyte-dummy-password");
  await verifyPassword(password, await dummyHashPromise);
  return false;
}

/** Lowercases and trims an email address before storing or looking it up. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// The 50 most common passwords (lowercase). Any of these is refused.
const COMMON_PASSWORDS = new Set([
  "123456", "password", "12345678", "qwerty", "123456789",
  "12345", "1234", "111111", "1234567", "dragon",
  "123123", "baseball", "abc123", "football", "monkey",
  "letmein", "696969", "shadow", "master", "666666",
  "qwertyuiop", "123321", "mustang", "1234567890", "michael",
  "654321", "superman", "1qaz2wsx", "7777777", "121212",
  "000000", "qazwsx", "123qwe", "killer", "trustno1",
  "jordan", "jennifer", "zxcvbnm", "asdfgh", "hunter",
  "buster", "soccer", "harley", "batman", "andrew",
  "tigger", "sunshine", "iloveyou", "password1", "welcome",
]);

/** Returns a friendly problem message, or null when the password is acceptable. */
export function passwordProblem(password: string, email: string): string | null {
  if (password.length < PASSWORD_MIN) {
    return `Use at least ${PASSWORD_MIN} characters.`;
  }
  if (password.length > PASSWORD_MAX) {
    return `Use at most ${PASSWORD_MAX} characters.`;
  }
  if (password.trim().toLowerCase() === normalizeEmail(email)) {
    return "Your password cannot be your email.";
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return "That password is too common. Please pick another.";
  }
  return null;
}

/** Makes a recovery code: 4 random words + a 2-digit number, e.g. "mango-river-lamp-tiger-42". */
export function newRecoveryCode(): string {
  const words = Array.from(
    { length: 4 },
    () => WORDS[crypto.randomInt(WORDS.length)]
  );
  const number = crypto.randomInt(10, 100);
  return [...words, String(number)].join("-");
}

/** Cleans what a person typed (spaces, capitals) so "Mango River ..." still matches. */
export function normalizeRecoveryCode(code: string): string {
  return code
    .trim()
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean)
    .join("-");
}

/** SHA-256 of the cleaned recovery code: the only form we store. */
export function hashRecoveryCode(code: string): string {
  return hashKey(normalizeRecoveryCode(code));
}

/** Constant-time check of a typed recovery code against the stored hash. */
export function recoveryCodeMatches(code: string, storedHash: string | null): boolean {
  if (!storedHash) return false;
  return safeEqual(hashRecoveryCode(code), storedHash);
}
