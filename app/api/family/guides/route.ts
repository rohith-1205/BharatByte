/**
 * GET /api/family/guides?elderId=...
 * Returns a family's guides for an elder (with current version + full version history).
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { elders, familyGuides, guideVersions } from "@/lib/db/schema";
import { UuidSchema } from "@/lib/guides/serverHelpers";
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
  const family = auth.family;

  const url = new URL(request.url);
  const elderIdParam = url.searchParams.get("elderId");

  if (elderIdParam !== null) {
    if (!UuidSchema.safeParse(elderIdParam).success) {
      return apiError("bad_request", "Elder not found.", 404);
    }
    const ownedElder = await db
      .select({ id: elders.id })
      .from(elders)
      .where(and(eq(elders.id, elderIdParam), eq(elders.familyId, family.id)))
      .limit(1);
    if (!ownedElder[0]) {
      return apiError("bad_request", "Elder not found.", 404);
    }
  }

  const guidesRows = await db
    .select()
    .from(familyGuides)
    .where(
      elderIdParam
        ? and(
            eq(familyGuides.familyId, family.id),
            eq(familyGuides.elderId, elderIdParam)
          )
        : eq(familyGuides.familyId, family.id)
    )
    .orderBy(desc(familyGuides.updatedAt));

  if (guidesRows.length === 0) {
    return json([], 200);
  }

  const rowIds = guidesRows.map((row) => row.id);
  const versionRows = await db
    .select()
    .from(guideVersions)
    .where(inArray(guideVersions.guideRowId, rowIds))
    .orderBy(desc(guideVersions.version));

  const versionsByGuideId = new Map<string, typeof versionRows>();
  for (const ver of versionRows) {
    const existingList = versionsByGuideId.get(ver.guideRowId) ?? [];
    existingList.push(ver);
    versionsByGuideId.set(ver.guideRowId, existingList);
  }

  const payload = guidesRows.map((guideRow) => {
    const versions = (versionsByGuideId.get(guideRow.id) ?? []).map((v) => ({
      version: v.version,
      guideJson: v.guideJson,
      createdAt: v.createdAt.toISOString(),
      approvedAt: v.approvedAt.toISOString(),
    }));
    const current =
      versions.find((v) => v.version === guideRow.currentVersion)?.guideJson ??
      versions[0]?.guideJson ??
      null;

    return {
      id: guideRow.id,
      guideId: guideRow.guideId,
      elderId: guideRow.elderId,
      app: guideRow.app,
      task: guideRow.task,
      language: guideRow.language,
      status: guideRow.status,
      currentVersion: guideRow.currentVersion,
      createdAt: guideRow.createdAt.toISOString(),
      updatedAt: guideRow.updatedAt.toISOString(),
      currentGuide: current,
      versions,
    };
  });

  return json(payload, 200);
}
