/**
 * GET and POST /api/family/contacts
 * Lists and creates up to 5 family contacts for the signed-in family account.
 * Enforces same-origin, Content-Type JSON, strict Zod validation, E.164 phone
 * normalization, per-family rate limits, and Cache-Control: no-store.
 */
import { asc, count, eq } from "drizzle-orm";
import {
  FamilyContactCreateSchema,
  MAX_FAMILY_CONTACTS,
} from "@/lib/contracts/contacts";
import { getDb } from "@/lib/db/client";
import { familyContacts } from "@/lib/db/schema";
import { getFamily } from "@/lib/security/auth";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import { checkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const CONTACTS_WRITE_LIMIT = 20;
const WINDOW_MS = 60_000;

export async function GET(request: Request) {
  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const family = await getFamily(request, db);
  if (!family) {
    return apiError("unauthorized", "Family session required.", 401);
  }

  const rows = await db
    .select({
      id: familyContacts.id,
      name: familyContacts.name,
      relation: familyContacts.relation,
      phone: familyContacts.phone,
      whatsapp: familyContacts.whatsapp,
    })
    .from(familyContacts)
    .where(eq(familyContacts.familyId, family.id))
    .orderBy(asc(familyContacts.sortOrder), asc(familyContacts.createdAt));

  return json({ contacts: rows }, 200);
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

  const family = await getFamily(request, db);
  if (!family) {
    return apiError("unauthorized", "Family session required.", 401);
  }

  const limit = checkRateLimit(
    `family-contacts:${family.id}`,
    CONTACTS_WRITE_LIMIT,
    WINDOW_MS
  );
  if (!limit.allowed) {
    return apiError(
      "rate_limited",
      "Please wait a minute and try again.",
      429
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsed = FamilyContactCreateSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return apiError(
      "bad_request",
      firstIssue || "Please check the contact details and phone number.",
      400
    );
  }

  const [{ total }] = await db
    .select({ total: count() })
    .from(familyContacts)
    .where(eq(familyContacts.familyId, family.id));

  if (Number(total) >= MAX_FAMILY_CONTACTS) {
    return apiError(
      "bad_request",
      `You can save up to ${MAX_FAMILY_CONTACTS} family contacts.`,
      400
    );
  }

  const now = new Date();
  const [created] = await db
    .insert(familyContacts)
    .values({
      familyId: family.id,
      name: parsed.data.name,
      relation: parsed.data.relation ?? null,
      phone: parsed.data.phone,
      whatsapp: parsed.data.whatsapp,
      sortOrder: Number(total),
      createdAt: now,
      updatedAt: now,
    })
    .returning({
      id: familyContacts.id,
      name: familyContacts.name,
      relation: familyContacts.relation,
      phone: familyContacts.phone,
      whatsapp: familyContacts.whatsapp,
    });

  return json(created, 201);
}
