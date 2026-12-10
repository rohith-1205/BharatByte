/**
 * POST /api/family/logout {}
 * Revokes this browser's session and clears the bb_family cookie.
 */
import { EmptyRequestSchema } from "@/lib/contracts/account";
import { readBody, startAccountRequest } from "@/lib/security/accountRoute";
import { clearFamilyCookie } from "@/lib/security/cookies";
import { requireFamilySession, revokeSession } from "@/lib/security/familySession";
import { json } from "@/lib/security/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const start = await startAccountRequest(request);
  if (!start.ok) return start.response;
  const db = start.value;

  const auth = await requireFamilySession(request, db);
  if (!auth.ok) return auth.response;

  const body = await readBody(request, EmptyRequestSchema);
  if (!body.ok) return body.response;

  await revokeSession(db, auth.session.id);
  const response = json({ ok: true as const });
  clearFamilyCookie(response);
  return response;
}
