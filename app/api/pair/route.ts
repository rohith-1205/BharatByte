/**
 * POST /api/pair
 * Generates a single-use 3-word pairing code valid for 10 minutes for an elder owned by
 * the signed-in family, replacing any older unused code for that elder. Rate-limited 5/min.
 */
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { PairCreateResponse } from "@/lib/contracts/pairing";
import { getDb } from "@/lib/db/client";
import { elders, pairingCodes } from "@/lib/db/schema";
import { requireFamilySession } from "@/lib/security/familySession";
import {
  getAppOrigin,
  requireJson,
  requireSameOrigin,
} from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import { hashKey } from "@/lib/security/keys";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { newWordCode } from "@/lib/security/wordlist";

export const runtime = "nodejs";

const PAIR_TTL_MS = 10 * 60 * 1000;
const PAIR_RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60 * 1000;

const PairRequestSchema = z.object({
  elderId: z.string().uuid(),
});

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) return originError;

  const jsonError = requireJson(request);
  if (jsonError) return jsonError;

  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const auth = await requireFamilySession(request, db);
  if (!auth.ok) return auth.response;
  const family = auth.family;

  const rl = checkRateLimit(
    `pair:${family.id}`,
    PAIR_RATE_LIMIT,
    RATE_WINDOW_MS
  );
  if (!rl.allowed) {
    return apiError(
      "rate_limited",
      "Too many pairing codes requested. Please wait a minute.",
      429
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsed = PairRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("bad_request", "Valid elderId is required.", 400);
  }

  const ownedElders = await db
    .select({ id: elders.id })
    .from(elders)
    .where(
      and(eq(elders.id, parsed.data.elderId), eq(elders.familyId, family.id))
    )
    .limit(1);

  const elder = ownedElders[0];
  if (!elder) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  // Replace any older unused pairing codes for this elder.
  await db
    .delete(pairingCodes)
    .where(
      and(eq(pairingCodes.elderId, elder.id), isNull(pairingCodes.usedAt))
    );

  const wordCode = newWordCode();
  const codeHash = hashKey(wordCode);
  const expiresAt = new Date(Date.now() + PAIR_TTL_MS);

  await db.insert(pairingCodes).values({
    familyId: family.id,
    elderId: elder.id,
    codeHash,
    expiresAt,
  });

  const origin = getAppOrigin(request);
  const payload: PairCreateResponse = {
    wordCode,
    qrPayload: `${origin}/connect?code=${wordCode}`,
    expiresAt: expiresAt.toISOString(),
  };

  return json(payload, 201);
}
