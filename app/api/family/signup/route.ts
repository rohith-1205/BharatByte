/**
 * POST /api/family/signup { familyName, email, password }
 * Creates a family with an email + password login, signs this browser in, and returns
 * the recovery code ONCE (only its SHA-256 is stored). A used email gets a generic 409.
 */
import { eq } from "drizzle-orm";
import { families } from "@/lib/db/schema";
import { SignupRequestSchema } from "@/lib/contracts/account";
import {
  readBody,
  startAccountRequest,
} from "@/lib/security/accountRoute";
import { setFamilyCookie } from "@/lib/security/cookies";
import { createFamilySession } from "@/lib/security/familySession";
import { apiError, json } from "@/lib/security/http";
import { hashKey, newKey } from "@/lib/security/keys";
import {
  hashPassword,
  hashRecoveryCode,
  newRecoveryCode,
  normalizeEmail,
  passwordProblem,
} from "@/lib/security/password";
import { checkSharedNetworkRateLimit } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const EMAIL_TAKEN = "That email can't be used. Try logging in instead.";

export async function POST(request: Request) {
  const start = await startAccountRequest(request);
  if (!start.ok) return start.response;
  const db = start.value;

  const rl = checkSharedNetworkRateLimit(
    request,
    "signup",
    10,
    60 * 60 * 1000,
    300
  );
  if (!rl.allowed) {
    return apiError(
      "rate_limited",
      "Too many tries. Please wait a little and try again.",
      429
    );
  }

  const body = await readBody(request, SignupRequestSchema);
  if (!body.ok) return body.response;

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
  let created: { id: string; name: string };
  try {
    [created] = await db
      .insert(families)
      .values({
        name: body.value.familyName,
        keyHash: hashKey(newKey()), // legacy column; this key is never handed out
        email,
        passwordHash: await hashPassword(body.value.password),
        recoveryHash: hashRecoveryCode(recoveryCode),
        passwordUpdatedAt: new Date(),
      })
      .returning({ id: families.id, name: families.name });
  } catch {
    // Unique email race: someone signed up with it a moment ago.
    return apiError("conflict", EMAIL_TAKEN, 409);
  }

  const { token } = await createFamilySession(db, created.id, request);
  const response = json({ family: created, recoveryCode }, 201);
  setFamilyCookie(response, token);
  return response;
}
