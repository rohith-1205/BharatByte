/**
 * GET /api/family/sessions
 * Lists the family's signed-in devices (label, created, last used, and which is this one).
 */
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { familySessions } from "@/lib/db/schema";
import { requireFamilySession } from "@/lib/security/familySession";
import { apiError, json } from "@/lib/security/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const auth = await requireFamilySession(request, db);
  if (!auth.ok) return auth.response;

  const rows = await db
    .select()
    .from(familySessions)
    .where(
      and(
        eq(familySessions.familyId, auth.family.id),
        isNull(familySessions.revokedAt),
        gt(familySessions.expiresAt, new Date())
      )
    )
    .orderBy(desc(familySessions.lastUsedAt));

  return json({
    sessions: rows.map((row) => ({
      id: row.id,
      label: row.deviceLabel ?? "Unknown device",
      createdAt: row.createdAt.toISOString(),
      lastUsedAt: row.lastUsedAt.toISOString(),
      current: row.id === auth.session.id,
    })),
  });
}
