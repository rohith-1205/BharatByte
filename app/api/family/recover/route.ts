/**
 * POST /api/family/recover { email, recoveryCode, newPassword }
 * Forgot password: the right recovery code sets a new password, signs out every device,
 * signs this browser in, and returns a NEW recovery code ONCE (the old one stops working).
 * Rate limited like login; wrong email and wrong code get the same answer.
 */
import { and, eq } from "drizzle-orm";
import { families } from "@/lib/db/schema";
import { RecoverRequestSchema } from "@/lib/contracts/account";
import {
  checkLoginRateLimit,
  readBody,
  startAccountRequest,
} from "@/lib/security/accountRoute";
import { setFamilyCookie } from "@/lib/security/cookies";
import {
  createFamilySession,
  revokeFamilySessions,
} from "@/lib/security/familySession";
import { apiError, json } from "@/lib/security/http";
import {
  hashPassword,
  hashRecoveryCode,
  newRecoveryCode,
  normalizeEmail,
  passwordProblem,
  recoveryCodeMatches,
} from "@/lib/security/password";

export const runtime = "nodejs";

const RECOVER_FAILED = "Email or recovery code is wrong";

export async function POST(request: Request) {
  const start = await startAccountRequest(request);
  if (!start.ok) return start.response;
  const db = start.value;

  const body = await readBody(request, RecoverRequestSchema);
  if (!body.ok) return body.response;

  const email = normalizeEmail(body.value.email);
  const limited = checkLoginRateLimit(request, "recover", email);
  if (limited) return limited;

  const rows = await db
    .select()
    .from(families)
    .where(eq(families.email, email))
    .limit(1);
  const family = rows[0];
  if (!family || !recoveryCodeMatches(body.value.recoveryCode, family.recoveryHash)) {
    return apiError("unauthorized", RECOVER_FAILED, 401);
  }

  const problem = passwordProblem(body.value.newPassword, email);
  if (problem) return apiError("bad_request", problem, 400);

  // Swap password and code only if the code was not used a moment ago by someone else.
  const newCode = newRecoveryCode();
  const updated = await db
    .update(families)
    .set({
      passwordHash: await hashPassword(body.value.newPassword),
      recoveryHash: hashRecoveryCode(newCode),
      passwordUpdatedAt: new Date(),
    })
    .where(
      and(eq(families.id, family.id), eq(families.recoveryHash, family.recoveryHash!))
    )
    .returning({ id: families.id });
  if (updated.length === 0) {
    return apiError("unauthorized", RECOVER_FAILED, 401);
  }

  await revokeFamilySessions(db, family.id);
  const { token } = await createFamilySession(db, family.id, request);
  const response = json({
    family: { id: family.id, name: family.name },
    recoveryCode: newCode,
  });
  setFamilyCookie(response, token);
  return response;
}
