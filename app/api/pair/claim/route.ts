/**
 * POST /api/pair/claim
 * Claims a single-use word pairing code on the elder's phone, issues an HttpOnly
 * bb_elder cookie backed by a freshly generated device key hash, and marks the code used.
 */
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import {
  WordCodeSchema,
  type PairClaimResponse,
} from "@/lib/contracts/pairing";
import { getDb } from "@/lib/db/client";
import { elders, pairingCodes } from "@/lib/db/schema";
import { setElderCookie } from "@/lib/security/cookies";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import { hashKey, newKey, safeEqual } from "@/lib/security/keys";
import { checkSharedNetworkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const CLAIM_RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60 * 1000;

const RawClaimBodySchema = z.object({
  wordCode: z.string().trim().min(1),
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

  // Two-tier limit: per-device/anon primary cap (10/min) + 30-device aggregate IP cap (300/min).
  const rl = checkSharedNetworkRateLimit(
    request,
    "claim",
    CLAIM_RATE_LIMIT,
    RATE_WINDOW_MS,
    CLAIM_RATE_LIMIT * 30
  );
  if (!rl.allowed) {
    return apiError(
      "rate_limited",
      "Too many attempts. Please wait a minute.",
      429
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const rawParsed = RawClaimBodySchema.safeParse(body);
  if (!rawParsed.success) {
    return apiError("bad_request", "wordCode is required.", 400);
  }

  // Normalise user-entered codes: trim, lowercase, and turn spaces into hyphens.
  const normalizedCode = rawParsed.data.wordCode
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");

  const validCode = WordCodeSchema.safeParse(normalizedCode);
  if (!validCode.success) {
    return apiError("bad_request", "Unknown pairing code.", 400);
  }

  const codeHash = hashKey(validCode.data);
  const matchingCodes = await db
    .select()
    .from(pairingCodes)
    .where(eq(pairingCodes.codeHash, codeHash))
    .limit(1);

  const codeRow = matchingCodes[0];
  if (!codeRow || !safeEqual(codeRow.codeHash, codeHash)) {
    return apiError("bad_request", "Unknown pairing code.", 400);
  }

  const now = new Date();
  if (codeRow.usedAt !== null) {
    return apiError(
      "already_used",
      "This pairing code was already used.",
      410
    );
  }
  if (codeRow.expiresAt.getTime() <= now.getTime()) {
    return apiError(
      "expired",
      "This pairing code has expired.",
      410
    );
  }

  const rawDeviceKey = newKey();
  const deviceKeyHash = hashKey(rawDeviceKey);

  // Atomically consume the one-time code and bind the new device key to the elder.
  const claimedElder = await db.transaction(async (tx) => {
    const consumed = await tx
      .update(pairingCodes)
      .set({ usedAt: now })
      .where(
        and(eq(pairingCodes.id, codeRow.id), isNull(pairingCodes.usedAt))
      )
      .returning({ id: pairingCodes.id });

    if (consumed.length === 0) {
      return null;
    }

    const [updatedElder] = await tx
      .update(elders)
      .set({
        deviceKeyHash,
        pairedAt: now,
        lastSeenAt: now,
        revokedAt: null,
      })
      .where(eq(elders.id, codeRow.elderId))
      .returning({
        displayName: elders.displayName,
        language: elders.language,
      });

    return updatedElder ?? null;
  });

  if (!claimedElder) {
    return apiError(
      "already_used",
      "This pairing code was already used.",
      410
    );
  }

  const payload: PairClaimResponse = {
    elderName: claimedElder.displayName,
    language: claimedElder.language,
  };
  const response = json(payload, 200);
  setElderCookie(response, rawDeviceKey);
  return response;
}
