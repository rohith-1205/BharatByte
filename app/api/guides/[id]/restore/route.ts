/**
 * POST /api/guides/[id]/restore
 * Copies a previous version of an owned guide into a new current version.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { familyGuides, guideVersions } from "@/lib/db/schema";
import { guideLint } from "@/lib/guides/guideLint";
import {
  findOwnedGuide,
  unsafeGuideResponse,
} from "@/lib/guides/serverHelpers";
import { requireFamilySession } from "@/lib/security/familySession";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";

export const runtime = "nodejs";

const RestoreBodySchema = z.object({
  version: z.number().int().min(1),
});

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
  const existing = await findOwnedGuide(db, family.id, id);
  if (!existing) {
    return apiError("bad_request", "Guide not found.", 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsed = RestoreBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiError("bad_request", "Provide a valid version number.", 400);
  }

  const targetRows = await db
    .select()
    .from(guideVersions)
    .where(
      and(
        eq(guideVersions.guideRowId, existing.id),
        eq(guideVersions.version, parsed.data.version)
      )
    )
    .limit(1);

  const targetVersionRow = targetRows[0];
  if (!targetVersionRow) {
    return apiError("bad_request", "Guide version not found.", 404);
  }

  const safety = guideLint(targetVersionRow.guideJson);
  if (!safety.ok) {
    return unsafeGuideResponse(safety);
  }

  const nextVersion = existing.currentVersion + 1;
  const restoredGuide = {
    ...targetVersionRow.guideJson,
    guide_version: String(nextVersion),
  };
  const lang = restoredGuide.languages[0];
  const taskLabel = restoredGuide.title[lang] ?? existing.task;
  const now = new Date();

  await db.insert(guideVersions).values({
    guideRowId: existing.id,
    version: nextVersion,
    guideJson: restoredGuide,
    createdAt: now,
    approvedAt: now,
  });

  await db
    .update(familyGuides)
    .set({
      app: restoredGuide.app_id,
      task: taskLabel,
      language: lang,
      currentVersion: nextVersion,
      updatedAt: now,
    })
    .where(eq(familyGuides.id, existing.id));

  return json(
    {
      id: existing.id,
      guideId: existing.guideId,
      version: nextVersion,
      restoredFrom: parsed.data.version,
      guide: restoredGuide,
    },
    201
  );
}
