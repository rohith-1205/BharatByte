/**
 * POST /api/family/set-login { email, password }
 * For older families that have no login yet (session required). Saves the email and
 * password and returns a recovery code ONCE. Families that already have a login get 409.
 */
import { eq } from "drizzle-orm";
import { families } from "@/lib/db/schema";
import { SetLoginRequestSchema } from "@/lib/contracts/account";
import {
  checkSimpleLimit,
  readBody,
  startAccountRequest,
} from "@/lib/security/accountRoute";
import { requireFamilySession } from "@/lib/security/familySession";
import { apiError, json } from "@/lib/security/http";
import {
  hashPassword,
  hashRecoveryCode,
  newRecoveryCode,
  normalizeEmail,
  passwordProblem,
} from "@/lib/security/password";

export const runtime = "nodejs";

const EMAIL_TAKEN = "That email can't be used. Please try another.";

export async function POST(request: Request) {
  const start = await startAccountRequest(request);
  if (!start.ok) return start.response;
  const db = start.value;

  const auth = await requireFamilySession(request, db);
  if (!auth.ok) return auth.response;

  const limited = checkSimpleLimit(`set-login:${auth.family.id}`, 10, 15 * 60 * 1000);
  if (limited) return limited;

  const body = await readBody(request, SetLoginRequestSchema);
  if (!body.ok) return body.response;

  if (auth.family.passwordHash !== null) {
    return apiError("conflict", "This family already has a login.", 409);
  }

  const email = normalizeEmail(body.value.email);
  const problem = passwordProblem(body.value.password, email);
  if (problem) return apiError("bad_request", problem, 400);

  const taken = await db
    .select({ id: families.id })
    .from(families)
    .where(eq(families.email, email))
    .limit(1);
  if (taken.length > 0) return apiError("conflict", EMAIL_TAKEN, 409);

  const recoveryCode = newRecoveryCode();
  try {
    await db
      .update(families)
      .set({
        email,
        passwordHash: await hashPassword(body.value.password),
        recoveryHash: hashRecoveryCode(recoveryCode),
        passwordUpdatedAt: new Date(),
      })
      .where(eq(families.id, auth.family.id));
  } catch {
    return apiError("conflict", EMAIL_TAKEN, 409);
  }

  return json({
    family: { id: auth.family.id, name: auth.family.name },
    recoveryCode,
  });
}
