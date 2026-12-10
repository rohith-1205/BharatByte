/**
 * GET /api/elder/guides
 * Returns the current published version of every family guide for the signed-in elder,
 * formatted as Guide v2[]. Returns 401 when unpaired or revoked.
 */
import { and, desc, eq } from "drizzle-orm";
import type { GuideV2 } from "@/lib/contracts/guide";
import { getDb } from "@/lib/db/client";
import { familyGuides, guideVersions } from "@/lib/db/schema";
import { getElder, touchElderLastSeen } from "@/lib/security/auth";
import { apiError, json } from "@/lib/security/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const session = await getElder(request, db);
  if (!session) {
    return apiError("unauthorized", "Elder session required.", 401);
  }

  await touchElderLastSeen(db, session.elder);

  const rows = await db
    .select({
      guideJson: guideVersions.guideJson,
    })
    .from(familyGuides)
    .innerJoin(
      guideVersions,
      and(
        eq(guideVersions.guideRowId, familyGuides.id),
        eq(guideVersions.version, familyGuides.currentVersion)
      )
    )
    .where(
      and(
        eq(familyGuides.elderId, session.elder.id),
        eq(familyGuides.familyId, session.family.id),
        eq(familyGuides.status, "published")
      )
    )
    .orderBy(desc(familyGuides.updatedAt));

  const guides: GuideV2[] = rows.map((r) => r.guideJson);
  return json(guides, 200);
}
