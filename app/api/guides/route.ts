/**
 * POST /api/guides
 * Saves a reviewed family guide as version 1 (status "published") for an owned elder.
 * Always re-runs guideLint() on the server and rejects unsafe guides with 422.
 */
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { elders, familyGuides, guideVersions } from "@/lib/db/schema";
import { guideLint } from "@/lib/guides/guideLint";
import {
  parseSubmittedFamilyGuide,
  unsafeGuideResponse,
  UuidSchema,
} from "@/lib/guides/serverHelpers";
import { requireFamilySession } from "@/lib/security/familySession";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";

export const runtime = "nodejs";

const SaveGuideBodySchema = z.object({
  elderId: z.string().min(1),
  guide: z.record(z.string(), z.unknown()),
});

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsedBody = SaveGuideBodySchema.safeParse(body);
  if (!parsedBody.success) {
    return apiError("bad_request", "Provide elderId and guide object.", 400);
  }

  if (!UuidSchema.safeParse(parsedBody.data.elderId).success) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  const ownedElder = await db
    .select()
    .from(elders)
    .where(
      and(
        eq(elders.id, parsedBody.data.elderId),
        eq(elders.familyId, family.id)
      )
    )
    .limit(1);

  if (!ownedElder[0]) {
    return apiError("bad_request", "Elder not found.", 404);
  }

  // Re-run safety linter on the server regardless of any prior client compile.
  const safety = guideLint(parsedBody.data.guide);
  if (!safety.ok) {
    return unsafeGuideResponse(safety);
  }

  const rawGuideId = parsedBody.data.guide.guide_id;
  let guideId =
    typeof rawGuideId === "string" && rawGuideId.startsWith("fam_")
      ? rawGuideId
      : `fam_${crypto.randomUUID()}`;

  const existingByGuideId = await db
    .select({ id: familyGuides.id })
    .from(familyGuides)
    .where(eq(familyGuides.guideId, guideId))
    .limit(1);
  if (existingByGuideId[0]) {
    guideId = `fam_${crypto.randomUUID()}`;
  }

  const validGuide = parseSubmittedFamilyGuide(parsedBody.data.guide, {
    familyId: family.id,
    elderId: ownedElder[0].id,
    guideId,
    version: 1,
  });

  if (!validGuide) {
    return apiError("bad_request", "Invalid family guide structure.", 400);
  }

  const lang = validGuide.languages[0];
  const taskLabel = validGuide.title[lang] ?? validGuide.app_id;
  const now = new Date();

  const [createdGuide] = await db
    .insert(familyGuides)
    .values({
      guideId: validGuide.guide_id,
      familyId: family.id,
      elderId: ownedElder[0].id,
      app: validGuide.app_id,
      task: taskLabel,
      language: lang,
      status: "published",
      currentVersion: 1,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  await db.insert(guideVersions).values({
    guideRowId: createdGuide.id,
    version: 1,
    guideJson: validGuide,
    createdAt: now,
    approvedAt: now,
  });

  return json(
    {
      id: createdGuide.id,
      guideId: createdGuide.guideId,
      version: 1,
      status: createdGuide.status,
      guide: validGuide,
    },
    201
  );
}
