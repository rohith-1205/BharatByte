/**
 * DELETE /api/family/sessions/[id]
 * Signs one device out. Only the family's own sessions can be found (others get 404).
 * Signing out this very device also clears its cookie.
 */
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { familySessions } from "@/lib/db/schema";
import { clearFamilyCookie } from "@/lib/security/cookies";
import { requireFamilySession } from "@/lib/security/familySession";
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

  const auth = await requireFamilySession(request, db);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return apiError("bad_request", "Device not found.", 404);
  }

  const revoked = await db
    .update(familySessions)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(familySessions.id, id),
        eq(familySessions.familyId, auth.family.id),
        isNull(familySessions.revokedAt)
      )
    )
    .returning({ id: familySessions.id });

  if (revoked.length === 0) {
    return apiError("bad_request", "Device not found.", 404);
  }

  const response = json({ ok: true as const });
  if (id === auth.session.id) clearFamilyCookie(response);
  return response;
}
