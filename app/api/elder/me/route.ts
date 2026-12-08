/**
 * GET /api/elder/me
 * Returns the paired elder profile and family name for a valid bb_elder cookie, else 401.
 */
import { getDb } from "@/lib/db/client";
import { getElder } from "@/lib/security/auth";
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

  return json({
    elderName: session.elder.displayName,
    language: session.elder.language,
    familyName: session.family.name,
  });
}
