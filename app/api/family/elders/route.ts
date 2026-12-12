/**
 * POST /api/family/elders
 * Creates a new unpaired elder profile under the signed-in family.
 */
import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { LangSchema } from "@/lib/contracts/guide";
import { getDb } from "@/lib/db/client";
import { elders } from "@/lib/db/schema";
import { requireFamilySession } from "@/lib/security/familySession";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import { checkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const MAX_ELDERS_PER_FAMILY = 5;

const ElderCreateSchema = z.object({
  displayName: z.string().trim().min(1).max(40),
  language: LangSchema,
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

  // Per-family write rate limit for adding elders.
  const rl = checkRateLimit(`family-elders-create:${family.id}`, 20, 60_000);
  if (!rl.allowed) {
    return apiError("rate_limited", "Please wait a minute and try again.", 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsed = ElderCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "bad_request",
      "Provide a displayName (1-40 chars) and language (en, ta, or hi).",
      400
    );
  }

  const [{ total }] = await db
    .select({ total: count() })
    .from(elders)
    .where(eq(elders.familyId, family.id));

  if (Number(total) >= MAX_ELDERS_PER_FAMILY) {
    return apiError(
      "bad_request",
      `You can add up to ${MAX_ELDERS_PER_FAMILY} parents per family.`,
      400
    );
  }

  const [created] = await db
    .insert(elders)
    .values({
      familyId: family.id,
      displayName: parsed.data.displayName,
      language: parsed.data.language,
    })
    .returning();

  return json(
    {
      id: created.id,
      displayName: created.displayName,
      language: created.language,
      status: "not_paired" as const,
      pairedAt: null,
      lastSeenAt: null,
      phone: null,
      phoneConsentAt: null,
    },
    201
  );
}
