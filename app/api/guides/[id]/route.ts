/**
 * DELETE /api/guides/[id]
 * Marks a family guide as "removed" so the elder device no longer receives it.
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { familyGuides } from "@/lib/db/schema";
import { findOwnedGuide } from "@/lib/guides/serverHelpers";
import { getFamily } from "@/lib/security/auth";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";

export const runtime = "nodejs";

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
  const existing = await findOwnedGuide(db, family.id, id);
  if (!existing) {
    return apiError("bad_request", "Guide not found.", 404);
  }

  await db
    .update(familyGuides)
    .set({
      status: "removed",
      updatedAt: new Date(),
    })
    .where(eq(familyGuides.id, existing.id));

  return json(
    {
      ok: true,
      id: existing.id,
      guideId: existing.guideId,
      status: "removed" as const,
    },
    200
  );
}
