/**
 * GET /api/family and POST /api/family
 * GET returns the logged-in family, its login status and its elders. It is the dashboard's
 * first call, so it is also where an old raw family-key cookie is swapped for a session once.
 * POST quickly creates a family without a login (older flow); the dashboard then asks the
 * family to set an email and password. New families use POST /api/family/signup.
 */
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { elders, families } from "@/lib/db/schema";
import {
  FAMILY_COOKIE_NAME,
  readCookie,
  setFamilyCookie,
} from "@/lib/security/cookies";
import {
  createFamilySession,
  requireFamilySession,
} from "@/lib/security/familySession";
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

  const auth = await requireFamilySession(request, db, { allowLegacyKey: true });
  if (!auth.ok) return auth.response;
  const family = auth.family;

  const elderRows = await db
    .select()
    .from(elders)
    .where(eq(elders.familyId, family.id))
    .orderBy(asc(elders.createdAt));

  const response = json({
    family: {
      id: family.id,
      name: family.name,
    },
    account: {
      email: family.email ?? null,
      // Old families made before logins existed must still set an email + password.
      hasLogin: family.passwordHash !== null,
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

  // Refresh the 30-day cookie; after a legacy swap this writes the new session token.
  const cookieToken = auth.newToken ?? readCookie(request, FAMILY_COOKIE_NAME);
  if (cookieToken) setFamilyCookie(response, cookieToken);
  return response;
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
  const existing = await requireFamilySession(request, db);
  if (existing.ok) {
    return json({ id: existing.family.id, name: existing.family.name }, 200);
  }

  // The family key is random and never handed out; the browser gets a session token.
  const keyHash = hashKey(newKey());

  const [created] = await db
    .insert(families)
    .values({
      name: parsed.data.name,
      keyHash,
    })
    .returning({ id: families.id, name: families.name });

  const { token } = await createFamilySession(db, created.id, request);
  const response = json({ id: created.id, name: created.name }, 201);
  setFamilyCookie(response, token);
  return response;
}
