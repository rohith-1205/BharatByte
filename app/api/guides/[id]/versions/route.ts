/**
 * POST /api/guides/[id]/versions
 * Validates and saves the next version of an existing family guide,
 * making it the active current_version. Re-checks guideLint on the server.
 */
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { familyGuides, guideVersions } from "@/lib/db/schema";
import { guideLint } from "@/lib/guides/guideLint";
import {
  findOwnedGuide,
  parseSubmittedFamilyGuide,
  unsafeGuideResponse,
} from "@/lib/guides/serverHelpers";
import { requireFamilySession } from "@/lib/security/familySession";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";

export const runtime = "nodejs";

const NewVersionBodySchema = z.object({
  guide: z.record(z.string(), z.unknown()),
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

  const parsedBody = NewVersionBodySchema.safeParse(body);
  if (!parsedBody.success) {
    return apiError("bad_request", "Provide guide object.", 400);
  }

  // Always re-run deterministic guide safety check on the server.
  const safety = guideLint(parsedBody.data.guide);
  if (!safety.ok) {
    return unsafeGuideResponse(safety);
  }

  const nextVersion = existing.currentVersion + 1;
  const validGuide = parseSubmittedFamilyGuide(parsedBody.data.guide, {
    familyId: family.id,
    elderId: existing.elderId,
    guideId: existing.guideId,
    version: nextVersion,
  });

  if (!validGuide) {
    return apiError("bad_request", "Invalid family guide structure.", 400);
  }

  const lang = validGuide.languages[0];
  const taskLabel = validGuide.title[lang] ?? existing.task;
  const now = new Date();

  await db.insert(guideVersions).values({
    guideRowId: existing.id,
    version: nextVersion,
    guideJson: validGuide,
    createdAt: now,
    approvedAt: now,
  });

  await db
    .update(familyGuides)
    .set({
      app: validGuide.app_id,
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
      guide: validGuide,
    },
    201
  );
}
