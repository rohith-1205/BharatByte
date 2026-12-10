/**
 * POST /api/family/elders/[id]/revoke
 * Revokes an elder's paired phone session by setting revoked_at and clearing device_key_hash.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { elders } from "@/lib/db/schema";
import { requireFamilySession } from "@/lib/security/familySession";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";

export const runtime = "nodejs";

const UuidSchema = z.string().uuid();

export async function POST(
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

  const auth = await requireFamilySession(request, db);
  if (!auth.ok) return auth.response;
  const family = auth.family;

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  const updated = await db
    .update(elders)
    .set({
      revokedAt: new Date(),
      deviceKeyHash: null,
    })
    .where(and(eq(elders.id, id), eq(elders.familyId, family.id)))
    .returning({ id: elders.id });

  if (updated.length === 0) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  return json({ ok: true }, 200);
}
