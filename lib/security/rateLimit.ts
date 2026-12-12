/**
 * Simple in-memory fixed-window rate limiter and per-instance concurrency guard.
 *
 * IMPORTANT: All counters and in-flight slots live in-memory inside this Node.js
 * process and are per function instance (best effort, NOT deployment-wide).
 * Multi-instance global limits require an external store like Redis (intentionally
 * omitted here so BharatByte runs with zero extra services).
 */
import crypto from "node:crypto";
import {
  DEVICE_COOKIE_NAME,
  ELDER_COOKIE_NAME,
  FAMILY_COOKIE_NAME,
  readCookie,
} from "@/lib/security/cookies";

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();
const inFlight = new Map<string, number>();

export const DEFAULT_EXPENSIVE_INFLIGHT_LIMIT = 5;

function shortHash(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex").slice(0, 16);
}

/** Extracts client IP from the first entry of x-forwarded-for, else "unknown". */
export function getClientIp(request: Request): string {
  const raw = request.headers.get("x-forwarded-for");
  if (!raw) return "unknown";
  const first = raw.split(",")[0]?.trim();
  return first || "unknown";
}

/**
 * Resolves a primary rate-limit actor key from session/device cookies (so devices
 * behind one venue Wi-Fi never collide), falling back to IP when cookies are absent
 * so clearing cookies cannot dodge per-client limits.
 */
export function getRateLimitActor(request: Request): string {
  const familyCookie = readCookie(request, FAMILY_COOKIE_NAME);
  if (familyCookie) return `family:${shortHash(familyCookie)}`;

  const elderCookie = readCookie(request, ELDER_COOKIE_NAME);
  if (elderCookie) return `elder:${shortHash(elderCookie)}`;

  const deviceCookie = readCookie(request, DEVICE_COOKIE_NAME);
  if (deviceCookie) return `device:${shortHash(deviceCookie)}`;

  return `anon:${getClientIp(request)}`;
}

/**
 * Checks and increments the counter for `key` within `windowMs`.
 * Returns whether the request is allowed and seconds until window reset.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: Math.ceil(windowMs / 1000) };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

/**
 * Two-tier limit for shared-network routes:
 * 1) Per-device/session limit (`perDeviceLimit`) prevents one spamming client or
 *    repeated cookie-less bursts (`anon:<ip>`).
 * 2) Aggregate per-IP limit (`perIpLimit`, default `perDeviceLimit * 30` for ~30
 *    devices on venue Wi-Fi) stops IP floods even when new device cookies are minted.
 */
export function checkSharedNetworkRateLimit(
  request: Request,
  routeKey: string,
  perDeviceLimit: number,
  windowMs: number,
  perIpLimit = perDeviceLimit * 30
): { allowed: boolean; retryAfterSec: number } {
  const actor = getRateLimitActor(request);
  const ip = getClientIp(request);

  const byActor = checkRateLimit(
    `${routeKey}:actor:${actor}`,
    perDeviceLimit,
    windowMs
  );
  const byIp = checkRateLimit(`${routeKey}:ip:${ip}`, perIpLimit, windowMs);

  if (byActor.allowed && byIp.allowed) {
    return {
      allowed: true,
      retryAfterSec: Math.max(byActor.retryAfterSec, byIp.retryAfterSec),
    };
  }

  return {
    allowed: false,
    retryAfterSec: Math.max(
      byActor.allowed ? 0 : byActor.retryAfterSec,
      byIp.allowed ? 0 : byIp.retryAfterSec
    ),
  };
}

/**
 * Acquires an in-memory per-instance concurrency slot (at most `maxInFlight` at once).
 * Returns a release callback when granted, or null when the instance is busy.
 */
export function acquireInFlightSlot(
  key: string,
  maxInFlight = DEFAULT_EXPENSIVE_INFLIGHT_LIMIT
): (() => void) | null {
  const active = inFlight.get(key) ?? 0;
  if (active >= maxInFlight) {
    return null;
  }
  inFlight.set(key, active + 1);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const next = (inFlight.get(key) ?? 1) - 1;
    if (next <= 0) {
      inFlight.delete(key);
    } else {
      inFlight.set(key, next);
    }
  };
}

/** Clears all in-memory rate limit buckets and in-flight counters (used in tests). */
export function clearRateLimits(): void {
  buckets.clear();
  inFlight.clear();
}
