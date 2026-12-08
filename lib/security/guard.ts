/**
 * Request origin and JSON content-type guards for state-changing API endpoints.
 * Handles reverse-proxy headers (x-forwarded-proto / x-forwarded-host) and optional NEXT_PUBLIC_APP_URL.
 */
import type { NextResponse } from "next/server";
import type { ApiError } from "@/lib/contracts/errors";
import { apiError } from "@/lib/security/http";
import { safeEqual } from "@/lib/security/keys";

/**
 * Resolves the canonical origin of this app from forwarded proxy headers when present,
 * otherwise falling back to request.url.
 */
export function getAppOrigin(request: Request): string {
  const fwdProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  const fwdHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();

  if (fwdHost && (fwdProto === "http" || fwdProto === "https")) {
    try {
      return new URL(`${fwdProto}://${fwdHost}`).origin;
    } catch {
      // Fall through to request.url when forwarded headers are malformed.
    }
  }

  return new URL(request.url).origin;
}

/**
 * Verifies that mutating requests carry an Origin header matching this app's origin
 * (or NEXT_PUBLIC_APP_URL when configured). Returns a 403 forbidden response otherwise.
 */
export function requireSameOrigin(
  request: Request
): NextResponse<ApiError> | null {
  const originHeader = request.headers.get("origin")?.trim();
  if (!originHeader) {
    return apiError("forbidden", "Missing Origin header.", 403);
  }

  let parsedOrigin: string;
  try {
    parsedOrigin = new URL(originHeader).origin;
  } catch {
    return apiError("forbidden", "Invalid Origin header.", 403);
  }

  const allowedOrigins = [getAppOrigin(request)];
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configuredUrl) {
    try {
      allowedOrigins.push(new URL(configuredUrl).origin);
    } catch {
      // Ignore invalid optional NEXT_PUBLIC_APP_URL configuration.
    }
  }

  const isAllowed = allowedOrigins.some((allowed) =>
    safeEqual(parsedOrigin, allowed)
  );
  if (!isAllowed) {
    return apiError("forbidden", "Cross-origin request blocked.", 403);
  }

  return null;
}

/**
 * Verifies that the request declares Content-Type: application/json.
 * Returns a 400 bad_request response otherwise.
 */
export function requireJson(request: Request): NextResponse<ApiError> | null {
  const contentType = request.headers.get("content-type")?.trim() ?? "";
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") {
    return apiError("bad_request", "Content-Type must be application/json.", 400);
  }
  return null;
}
