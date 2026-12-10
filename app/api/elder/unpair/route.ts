/**
 * POST /api/elder/unpair
 * Lets the elder disconnect their own device from the family.
 * Enforces same-origin, rate limit, sets revoked_at and clears device_key_hash,
 * clears the HttpOnly bb_elder cookie, and returns 204 with Cache-Control: no-store.
 */
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { elders } from "@/lib/db/schema";
import { getElder } from "@/lib/security/auth";
import { clearElderCookie } from "@/lib/security/cookies";
import { requireSameOrigin } from "@/lib/security/guard";
import { apiError } from "@/lib/security/http";
import { checkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const UNPAIR_LIMIT = 10;
const WINDOW_MS = 60_000;

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) return originError;

  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const session = await getElder(request, db);
  if (!session) {
    return apiError("unauthorized", "Elder device is not signed in.", 401);
  }

  const limit = checkRateLimit(
    `elder-unpair:${session.elder.id}`,
    UNPAIR_LIMIT,
    WINDOW_MS
  );
  if (!limit.allowed) {
    return apiError(
      "rate_limited",
      "Please wait a minute and try again.",
      429
    );
  }

  await db
    .update(elders)
    .set({
      revokedAt: new Date(),
      deviceKeyHash: null,
    })
    .where(eq(elders.id, session.elder.id));

  const response = new NextResponse(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store",
    },
  });
  clearElderCookie(response);
  return response;
}
