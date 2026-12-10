/**
 * POST /api/family/login { email, password }
 * Signs a family in and sets the bb_family session cookie. Wrong email and wrong password
 * get the same answer and take the same time. 5 tries per 15 minutes per IP and per email.
 */
import { eq } from "drizzle-orm";
import { families } from "@/lib/db/schema";
import { LoginRequestSchema } from "@/lib/contracts/account";
import {
  checkLoginRateLimit,
  readBody,
  startAccountRequest,
} from "@/lib/security/accountRoute";
import { setFamilyCookie } from "@/lib/security/cookies";
import { createFamilySession } from "@/lib/security/familySession";
import { apiError, json } from "@/lib/security/http";
import {
  normalizeEmail,
  verifyAgainstDummy,
  verifyPassword,
} from "@/lib/security/password";

export const runtime = "nodejs";

const LOGIN_FAILED_MESSAGE = "Email or password is wrong";

export async function POST(request: Request) {
  const start = await startAccountRequest(request);
  if (!start.ok) return start.response;
  const db = start.value;

  const body = await readBody(request, LoginRequestSchema);
  if (!body.ok) return body.response;

  const email = normalizeEmail(body.value.email);
  const limited = checkLoginRateLimit(request, "login", email);
  if (limited) return limited;

  const rows = await db
    .select()
    .from(families)
    .where(eq(families.email, email))
    .limit(1);
  const family = rows[0];

  const passwordOk = family?.passwordHash
    ? await verifyPassword(body.value.password, family.passwordHash)
    : await verifyAgainstDummy(body.value.password);

  if (!family || !passwordOk) {
    return apiError("unauthorized", LOGIN_FAILED_MESSAGE, 401);
  }

  const { token } = await createFamilySession(db, family.id, request);
  const response = json({ family: { id: family.id, name: family.name } });
  setFamilyCookie(response, token);
  return response;
}
