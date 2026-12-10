/**
 * DELETE /api/family/elders/[id]
 * Deletes an elder profile owned by the signed-in family and cascades its pairing codes.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ElderPhonePatchSchema } from "@/lib/contracts/contacts";
import { getDb } from "@/lib/db/client";
import { elders } from "@/lib/db/schema";
import { getFamily } from "@/lib/security/auth";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import { checkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const UuidSchema = z.string().uuid();
const ELDER_PHONE_LIMIT = 20;
const WINDOW_MS = 60_000;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originError = requireSameOrigin(request);
  if (originError) return originError;

  const jsonError = requireJson(request);
  if (jsonError) return jsonError;

  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const family = await getFamily(request, db);
  if (!family) {
    return apiError("unauthorized", "Family session required.", 401);
  }

  const limit = checkRateLimit(
    `family-elder-phone:${family.id}`,
    ELDER_PHONE_LIMIT,
    WINDOW_MS
  );
  if (!limit.allowed) {
    return apiError(
      "rate_limited",
      "Please wait a minute and try again.",
      429
    );
  }

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsed = ElderPhonePatchSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return apiError(
      "bad_request",
      firstIssue || "Valid phone number and consent are required.",
      400
    );
  }

  const normalizedPhone = parsed.data.phone;
  const consentAt = normalizedPhone ? new Date() : null;

  const updated = await db
    .update(elders)
    .set({
      phone: normalizedPhone,
      phoneConsentAt: consentAt,
    })
    .where(and(eq(elders.id, id), eq(elders.familyId, family.id)))
    .returning({
      id: elders.id,
      phone: elders.phone,
      phoneConsentAt: elders.phoneConsentAt,
    });

  if (updated.length === 0) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  return json(
    {
      id: updated[0].id,
      phone: updated[0].phone ?? null,
      phoneConsentAt: updated[0].phoneConsentAt
        ? updated[0].phoneConsentAt.toISOString()
        : null,
    },
    200
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originError = requireSameOrigin(request);
  if (originError) return originError;

  const jsonError = requireJson(request);
  if (jsonError) return jsonError;

  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const family = await getFamily(request, db);
  if (!family) {
    return apiError("unauthorized", "Family session required.", 401);
  }

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  const deleted = await db
    .delete(elders)
    .where(and(eq(elders.id, id), eq(elders.familyId, family.id)))
    .returning({ id: elders.id });

  if (deleted.length === 0) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  return json({ ok: true }, 200);
}
