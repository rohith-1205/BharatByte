/**
 * PATCH and DELETE /api/family/contacts/[id]
 * Updates or deletes a family contact owned by the signed-in family account.
 * Returns 404 when the contact does not exist or belongs to another family.
 */
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { FamilyContactPatchSchema } from "@/lib/contracts/contacts";
import { getDb } from "@/lib/db/client";
import { familyContacts } from "@/lib/db/schema";
import { getFamily } from "@/lib/security/auth";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import { checkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const UuidSchema = z.string().uuid();
const CONTACTS_MUTATE_LIMIT = 30;
const WINDOW_MS = 60_000;

export async function PATCH(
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

  const family = await getFamily(request, db);
  if (!family) {
    return apiError("unauthorized", "Family session required.", 401);
  }

  const limit = checkRateLimit(
    `family-contacts-mutate:${family.id}`,
    CONTACTS_MUTATE_LIMIT,
    WINDOW_MS
  );
  if (!limit.allowed) {
    return apiError(
      "rate_limited",
      "Please wait a minute and try again.",
      429
    );
  }

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return apiError("bad_request", "Contact not found.", 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsed = FamilyContactPatchSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message;
    return apiError(
      "bad_request",
      firstIssue || "Please check the contact details and phone number.",
      400
    );
  }

  const updates: Partial<typeof familyContacts.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.relation !== undefined) {
    updates.relation = parsed.data.relation ?? null;
  }
  if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone;
  if (parsed.data.whatsapp !== undefined) updates.whatsapp = parsed.data.whatsapp;

  const updated = await db
    .update(familyContacts)
    .set(updates)
    .where(and(eq(familyContacts.id, id), eq(familyContacts.familyId, family.id)))
    .returning({
      id: familyContacts.id,
      name: familyContacts.name,
      relation: familyContacts.relation,
      phone: familyContacts.phone,
      whatsapp: familyContacts.whatsapp,
    });

  if (updated.length === 0) {
    return apiError("bad_request", "Contact not found.", 404);
  }

  return json(updated[0], 200);
}

export async function DELETE(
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

  const family = await getFamily(request, db);
  if (!family) {
    return apiError("unauthorized", "Family session required.", 401);
  }

  const limit = checkRateLimit(
    `family-contacts-mutate:${family.id}`,
    CONTACTS_MUTATE_LIMIT,
    WINDOW_MS
  );
  if (!limit.allowed) {
    return apiError(
      "rate_limited",
      "Please wait a minute and try again.",
      429
    );
  }

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return apiError("bad_request", "Contact not found.", 404);
  }

  const deleted = await db
    .delete(familyContacts)
    .where(and(eq(familyContacts.id, id), eq(familyContacts.familyId, family.id)))
    .returning({ id: familyContacts.id });

  if (deleted.length === 0) {
    return apiError("bad_request", "Contact not found.", 404);
  }

  return json({ ok: true }, 200);
}
