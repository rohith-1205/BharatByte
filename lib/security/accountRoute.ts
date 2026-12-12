/**
 * Small shared steps for the family login routes: the same-origin + JSON guards, a
 * database check, strict body parsing, and login-style rate limits (per IP and per email).
 * Never logs or echoes passwords, tokens or recovery codes.
 */
import type { NextResponse } from "next/server";
import type { z } from "zod";
import { getDb, type AppDb } from "@/lib/db/client";
import type { ApiError } from "@/lib/contracts/errors";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError } from "@/lib/security/http";
import {
  checkRateLimit,
  checkSharedNetworkRateLimit,
} from "@/lib/security/rateLimit";

export const LOGIN_LIMIT = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

type Step<T> = { ok: true; value: T } | { ok: false; response: NextResponse<ApiError> };

/** Origin + JSON guards, then the database. Use at the top of every mutating login route. */
export async function startAccountRequest(request: Request): Promise<Step<AppDb>> {
  const originError = requireSameOrigin(request);
  if (originError) return { ok: false, response: originError };

  const jsonError = requireJson(request);
  if (jsonError) return { ok: false, response: jsonError };

  const db = await getDb();
  if (!db) {
    return {
      ok: false,
      response: apiError("not_configured", "Family features need a database.", 503),
    };
  }
  return { ok: true, value: db };
}

/** Reads the JSON body and checks it with a strict Zod schema. */
export async function readBody<S extends z.ZodType>(
  request: Request,
  schema: S
): Promise<Step<z.infer<S>>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: apiError("bad_request", "Invalid JSON body.", 400) };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      response: apiError("bad_request", "Please check the form and try again.", 400),
    };
  }
  return { ok: true, value: parsed.data };
}

/**
 * Login-style limit: 5 tries per 15 minutes per IP AND per email (both must allow).
 * `action` keeps login and recovery counters separate.
 */
export function checkLoginRateLimit(
  request: Request,
  action: "login" | "recover",
  email: string
): NextResponse<ApiError> | null {
  // Per-device (or anon-IP fallback) + 30-device aggregate IP cap, paired with per-email cap.
  const byClient = checkSharedNetworkRateLimit(
    request,
    action,
    LOGIN_LIMIT,
    LOGIN_WINDOW_MS,
    LOGIN_LIMIT * 30
  );
  const byEmail = checkRateLimit(
    `${action}-email:${email}`,
    LOGIN_LIMIT,
    LOGIN_WINDOW_MS
  );
  if (byClient.allowed && byEmail.allowed) return null;

  const wait = Math.max(byClient.retryAfterSec, byEmail.retryAfterSec);
  const response = apiError(
    "rate_limited",
    "Too many tries. Please wait 15 minutes and try again.",
    429
  );
  response.headers.set("Retry-After", String(wait));
  return response;
}

/** A simple per-key limit for other account actions (signup, set-login, change-password). */
export function checkSimpleLimit(
  key: string,
  limit: number,
  windowMs: number
): NextResponse<ApiError> | null {
  const rl = checkRateLimit(key, limit, windowMs);
  if (rl.allowed) return null;
  const response = apiError(
    "rate_limited",
    "Too many tries. Please wait a little and try again.",
    429
  );
  response.headers.set("Retry-After", String(rl.retryAfterSec));
  return response;
}
