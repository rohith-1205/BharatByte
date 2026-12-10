/**
 * Browser calls for family login: sign up, log in, recover, set a login, change the
 * password, list and sign out devices, and sign out. Every answer is checked with Zod.
 */
import { z } from "zod";
import {
  FamilyDevicesResponseSchema,
  LoginResponseSchema,
  RecoveryCodeResponseSchema,
  type FamilyDevice,
  type LoginResponse,
  type RecoveryCodeResponse,
} from "@/lib/contracts/account";
import { requestContract, type ClientResult } from "@/lib/familyClient";

const OkSchema = z.object({ ok: z.literal(true) }).passthrough();

/** POSTs a JSON body to a family account route. */
function postJson<T>(
  url: string,
  body: unknown,
  schema: z.ZodType<T>
): Promise<ClientResult<T>> {
  return requestContract(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    schema
  );
}

export function signUpFamily(input: {
  familyName: string;
  email: string;
  password: string;
}): Promise<ClientResult<RecoveryCodeResponse>> {
  return postJson("/api/family/signup", input, RecoveryCodeResponseSchema);
}

export function logInFamily(input: {
  email: string;
  password: string;
}): Promise<ClientResult<LoginResponse>> {
  return postJson("/api/family/login", input, LoginResponseSchema);
}

export function recoverFamily(input: {
  email: string;
  recoveryCode: string;
  newPassword: string;
}): Promise<ClientResult<RecoveryCodeResponse>> {
  return postJson("/api/family/recover", input, RecoveryCodeResponseSchema);
}

export function setFamilyLogin(input: {
  email: string;
  password: string;
}): Promise<ClientResult<RecoveryCodeResponse>> {
  return postJson("/api/family/set-login", input, RecoveryCodeResponseSchema);
}

export function changeFamilyPassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<ClientResult<{ ok: true }>> {
  return postJson("/api/family/change-password", input, OkSchema);
}

export function logOutFamily(): Promise<ClientResult<{ ok: true }>> {
  return postJson("/api/family/logout", {}, OkSchema);
}

export function logOutAllDevices(
  keepCurrent: boolean
): Promise<ClientResult<{ ok: true }>> {
  return postJson("/api/family/logout-all", { keepCurrent }, OkSchema);
}

export async function listFamilyDevices(): Promise<ClientResult<FamilyDevice[]>> {
  const res = await requestContract(
    "/api/family/sessions",
    { method: "GET" },
    FamilyDevicesResponseSchema
  );
  return res.ok ? { ok: true, data: res.data.sessions } : res;
}

export function signOutDevice(id: string): Promise<ClientResult<{ ok: true }>> {
  return requestContract(
    `/api/family/sessions/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    },
    OkSchema
  );
}

/** A friendly strength hint for the password box (not a rule; the server decides). */
export function passwordStrengthHint(password: string): {
  label: string;
  level: 0 | 1 | 2 | 3;
} {
  if (password.length === 0) return { label: "Use 8 or more characters", level: 0 };
  if (password.length < 8) return { label: "Too short", level: 0 };
  let score = 0;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (score >= 3) return { label: "Strong", level: 3 };
  if (score >= 1) return { label: "Okay", level: 2 };
  return { label: "Weak: add numbers or more words", level: 1 };
}
