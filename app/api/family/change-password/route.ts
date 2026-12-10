/**
 * POST /api/family/change-password { currentPassword, newPassword }
 * Checks the current password, saves the new one, and signs out every OTHER device.
 */
import { eq } from "drizzle-orm";
import { families } from "@/lib/db/schema";
import { ChangePasswordRequestSchema } from "@/lib/contracts/account";
import {
  checkSimpleLimit,
  readBody,
  startAccountRequest,
} from "@/lib/security/accountRoute";
import {
  requireFamilySession,
  revokeFamilySessions,
} from "@/lib/security/familySession";
import { apiError, json } from "@/lib/security/http";
import {
  hashPassword,
  passwordProblem,
  verifyPassword,
} from "@/lib/security/password";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const start = await startAccountRequest(request);
  if (!start.ok) return start.response;
  const db = start.value;

  const auth = await requireFamilySession(request, db);
  if (!auth.ok) return auth.response;

  const limited = checkSimpleLimit(
    `change-password:${auth.family.id}`,
    5,
    15 * 60 * 1000
  );
  if (limited) return limited;

  const body = await readBody(request, ChangePasswordRequestSchema);
  if (!body.ok) return body.response;

  const { family } = auth;
  if (!family.passwordHash || !family.email) {
    return apiError("bad_request", "Set an email and password first.", 400);
  }

  const currentOk = await verifyPassword(body.value.currentPassword, family.passwordHash);
  if (!currentOk) {
    return apiError("unauthorized", "Your current password is wrong.", 401);
  }

  const problem = passwordProblem(body.value.newPassword, family.email);
  if (problem) return apiError("bad_request", problem, 400);

  await db
    .update(families)
    .set({
      passwordHash: await hashPassword(body.value.newPassword),
      passwordUpdatedAt: new Date(),
    })
    .where(eq(families.id, family.id));

  const signedOut = await revokeFamilySessions(db, family.id, auth.session.id);
  return json({ ok: true as const, signedOut });
}
