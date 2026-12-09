/**
 * POST /api/alerts/[id]/seen
 * Marks an alert owned by the signed-in family as seen.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { alerts } from "@/lib/db/schema";
import { getFamily } from "@/lib/security/auth";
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

  const family = await getFamily(request, db);
  if (!family) {
    return apiError("unauthorized", "Family session required.", 401);
  }

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return apiError("bad_request", "Alert not found.", 404);
  }

  const updated = await db
    .update(alerts)
    .set({ seenAt: new Date() })
    .where(and(eq(alerts.id, id), eq(alerts.familyId, family.id)))
    .returning({ id: alerts.id });

  if (updated.length === 0) {
    return apiError("bad_request", "Alert not found.", 404);
  }

  return json({ ok: true }, 200);
}
