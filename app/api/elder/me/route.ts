/**
 * GET /api/elder/me
 * Returns the paired elder profile, family name, pairing timestamp, and up to
 * 5 saved family contacts for a valid bb_elder cookie, else 401.
 */
import { asc, eq } from "drizzle-orm";
import { MAX_FAMILY_CONTACTS } from "@/lib/contracts/contacts";
import { getDb } from "@/lib/db/client";
import { familyContacts } from "@/lib/db/schema";
import { getElder, touchElderLastSeen } from "@/lib/security/auth";
import { apiError, json } from "@/lib/security/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const db = await getDb();
  if (!db) {
    return apiError("not_configured", "Family features need a database.", 503);
  }

  const session = await getElder(request, db);
  if (!session) {
    return apiError("unauthorized", "Elder device is not signed in.", 401);
  }

  await touchElderLastSeen(db, session.elder);

  const contactRows = await db
    .select({
      id: familyContacts.id,
      name: familyContacts.name,
      relation: familyContacts.relation,
      phone: familyContacts.phone,
      whatsapp: familyContacts.whatsapp,
    })
    .from(familyContacts)
    .where(eq(familyContacts.familyId, session.family.id))
    .orderBy(asc(familyContacts.sortOrder), asc(familyContacts.createdAt))
    .limit(MAX_FAMILY_CONTACTS);

  return json({
    elderName: session.elder.displayName,
    language: session.elder.language,
    familyName: session.family.name,
    pairedAt: session.elder.pairedAt ? session.elder.pairedAt.toISOString() : null,
    contacts: contactRows,
  });
}
