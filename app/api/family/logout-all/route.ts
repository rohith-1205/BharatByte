/**
 * POST /api/family/logout-all { keepCurrent?: boolean }
 * Signs the family out everywhere. With keepCurrent: true this browser stays signed in.
 */
import { LogoutAllRequestSchema } from "@/lib/contracts/account";
import { readBody, startAccountRequest } from "@/lib/security/accountRoute";
import { clearFamilyCookie } from "@/lib/security/cookies";
import {
  requireFamilySession,
  revokeFamilySessions,
} from "@/lib/security/familySession";
import { json } from "@/lib/security/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const start = await startAccountRequest(request);
  if (!start.ok) return start.response;
  const db = start.value;

  const auth = await requireFamilySession(request, db);
  if (!auth.ok) return auth.response;

  const body = await readBody(request, LogoutAllRequestSchema);
  if (!body.ok) return body.response;

  const keepCurrent = body.value.keepCurrent === true;
  const revoked = await revokeFamilySessions(
    db,
    auth.family.id,
    keepCurrent ? auth.session.id : undefined
  );

  const response = json({ ok: true as const, revoked });
  if (!keepCurrent) clearFamilyCookie(response);
  return response;
}
