/**
 * GET /api/family and POST /api/family
 * Creates or retrieves a family session (stored only as a SHA-256 key hash, with raw
 * key delivered exclusively in the HttpOnly bb_family cookie) and lists paired/unpaired elders.
 */
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { elders, families } from "@/lib/db/schema";
import { getFamily } from "@/lib/security/auth";
import { setFamilyCookie } from "@/lib/security/cookies";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import { hashKey, newKey } from "@/lib/security/keys";

export const runtime = "nodejs";

const FamilyCreateSchema = z.object({
  name: z.string().trim().min(1).max(60),
});

export async function GET(request: Request) {
  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const family = await getFamily(request, db);
  if (!family) {
    return apiError("unauthorized", "Family session required.", 401);
  }

  const elderRows = await db
    .select()
    .from(elders)
    .where(eq(elders.familyId, family.id))
    .orderBy(asc(elders.createdAt));

  return json({
    family: {
      id: family.id,
      name: family.name,
    },
    elders: elderRows.map((row) => ({
      id: row.id,
      displayName: row.displayName,
      language: row.language,
      status:
        row.revokedAt !== null
          ? ("revoked" as const)
          : row.pairedAt !== null && row.deviceKeyHash !== null
            ? ("paired" as const)
            : ("not_paired" as const),
      pairedAt: row.pairedAt ? row.pairedAt.toISOString() : null,
      lastSeenAt: row.lastSeenAt ? row.lastSeenAt.toISOString() : null,
      phone: row.phone ?? null,
      phoneConsentAt: row.phoneConsentAt
        ? row.phoneConsentAt.toISOString()
        : null,
    })),
  });
}

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) return originError;

  const jsonError = requireJson(request);
  if (jsonError) return jsonError;

  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsed = FamilyCreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "bad_request",
      "Family name must be between 1 and 60 characters.",
      400
    );
  }

  // Reuse an already valid bb_family session instead of overwriting it.
  const existing = await getFamily(request, db);
  if (existing) {
    return json({ id: existing.id, name: existing.name }, 200);
  }

  const rawKey = newKey();
  const keyHash = hashKey(rawKey);

  const [created] = await db
    .insert(families)
    .values({
      name: parsed.data.name,
      keyHash,
    })
    .returning({ id: families.id, name: families.name });

  const response = json({ id: created.id, name: created.name }, 201);
  setFamilyCookie(response, rawKey);
  return response;
}
