/**
 * Shared Postgres ownership lookup and safety-error response helpers for
 * family guide CRUD and versioning routes.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { GuideSchema, type GuideV2 } from "@/lib/contracts/guide";
import type { TeachSafety } from "@/lib/contracts/teach";
import type { AppDb } from "@/lib/db/client";
import { familyGuides, type FamilyGuideRow } from "@/lib/db/schema";
import { json } from "@/lib/security/http";

export const UuidSchema = z.string().uuid();

/**
 * Looks up a family guide by its UUID row id OR its `fam_...` guide_id,
 * scoped strictly to the signed-in family (`familyId`). Returns null if missing.
 */
export async function findOwnedGuide(
  db: AppDb,
  familyId: string,
  idOrGuideId: string
): Promise<FamilyGuideRow | null> {
  const isUuid = UuidSchema.safeParse(idOrGuideId).success;
  if (!isUuid && !idOrGuideId.startsWith("fam_")) {
    return null;
  }

  const rows = await db
    .select()
    .from(familyGuides)
    .where(
      and(
        isUuid
          ? eq(familyGuides.id, idOrGuideId)
          : eq(familyGuides.guideId, idOrGuideId),
        eq(familyGuides.familyId, familyId)
      )
    )
    .limit(1);

  return rows[0] ?? null;
}

/** Returns a standardized 422 unsafe_guide response including all lint problems. */
export function unsafeGuideResponse(safety: TeachSafety) {
  const message =
    safety.problems.map((p) => p.reason).join(" ") ||
    "Guide failed safety checks.";
  return json(
    {
      error: {
        code: "unsafe_guide" as const,
        message,
      },
      problems: safety.problems,
    },
    422
  );
}

/**
 * Stamps server-owned family metadata onto a submitted guide and parses it
 * against GuideSchema. Returns null if structural validation fails.
 */
export function parseSubmittedFamilyGuide(
  rawGuide: unknown,
  meta: {
    familyId: string;
    elderId: string;
    guideId: string;
    version: number;
  }
): GuideV2 | null {
  if (!rawGuide || typeof rawGuide !== "object") return null;
  const candidate = {
    ...(rawGuide as Record<string, unknown>),
    source: "family" as const,
    family_id: meta.familyId,
    elder_id: meta.elderId,
    guide_id: meta.guideId,
    guide_version: String(meta.version),
  };

  const parsed = GuideSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}
