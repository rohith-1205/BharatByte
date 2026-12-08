/**
 * DELETE /api/family/elders/[id]
 * Deletes an elder profile owned by the signed-in family and cascades its pairing codes.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { elders } from "@/lib/db/schema";
import { getFamily } from "@/lib/security/auth";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";

export const runtime = "nodejs";

const UuidSchema = z.string().uuid();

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
