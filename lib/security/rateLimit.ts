/**
 * Simple in-memory fixed-window rate limiter keyed by client/family identity and route.
 * NOTE: Suitable for single-instance / finale prototype deployments; multi-instance
 * production deployments require a shared external store (such as Redis).
 */

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();

/** Extracts client IP from the first entry of x-forwarded-for, else "unknown". */
export function getClientIp(request: Request): string {
  const raw = request.headers.get("x-forwarded-for");
  if (!raw) return "unknown";
  const first = raw.split(",")[0]?.trim();
  return first || "unknown";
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

/** Clears all in-memory rate limit buckets (used in tests). */
export function clearRateLimits(): void {
  buckets.clear();
}
