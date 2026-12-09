/**
 * Typed same-origin fetch client for BharatByte's family & elder pairing APIs.
 * Every response and error body is validated with lib/contracts Zod schemas, and
 * all mutating requests send Content-Type: application/json cleanly.
 */
import { z } from "zod";
import { AlertViewSchema, type AlertView } from "@/lib/contracts/alert";
import { ApiErrorSchema, type ApiErrorCode } from "@/lib/contracts/errors";
import { LangSchema } from "@/lib/contracts/guide";
import {
  PairClaimResponseSchema,
  PairCreateResponseSchema,
  type PairClaimResponse,
  type PairCreateResponse,
} from "@/lib/contracts/pairing";
import type { Lang } from "@/lib/types";

export type FamilyClientErrorCode = ApiErrorCode | "network_error" | "invalid_response";

export type ClientResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: FamilyClientErrorCode; message: string; status: number };

const FamilyIdentitySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

export type FamilyIdentity = z.infer<typeof FamilyIdentitySchema>;

export const FamilyElderSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  language: LangSchema,
  status: z.enum(["not_paired", "paired", "revoked"]),
  pairedAt: z.string().nullable(),
});

export type FamilyElderSummary = z.infer<typeof FamilyElderSchema>;

const FamilyDashboardSchema = z.object({
  family: FamilyIdentitySchema,
  elders: z.array(FamilyElderSchema),
});

export type FamilyDashboardData = z.infer<typeof FamilyDashboardSchema>;

const ElderMeSchema = z.object({
  elderName: z.string().min(1),
  language: LangSchema,
  familyName: z.string().min(1),
});

export type ElderMeData = z.infer<typeof ElderMeSchema>;

const OkResponseSchema = z.object({
  ok: z.literal(true),
});

export async function requestContract<T>(
  url: string,
  options: RequestInit,
  schema: z.ZodType<T>
): Promise<ClientResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "same-origin",
      ...options,
    });
  } catch {
    return {
      ok: false,
      code: "network_error",
      message: "Could not reach the server. Please try again.",
      status: 0,
    };
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const parsedErr = ApiErrorSchema.safeParse(body);
    if (parsedErr.success) {
      return {
        ok: false,
        code: parsedErr.data.error.code,
        message: parsedErr.data.error.message,
        status: response.status,
      };
    }

    return {
      ok: false,
      code: response.status === 503 ? "not_configured" : "bad_request",
      message: "Request failed. Please try again.",
      status: response.status,
    };
  }

  const parsedData = schema.safeParse(body);
  if (!parsedData.success) {
    return {
      ok: false,
      code: "invalid_response",
      message: "Unexpected response from server.",
      status: response.status,
    };
  }

  return { ok: true, data: parsedData.data };
}

/** Creates or retrieves the current family account session via bb_family cookie. */
export function createFamily(
  name: string
): Promise<ClientResult<FamilyIdentity>> {
  return requestContract(
    "/api/family",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    },
    FamilyIdentitySchema
  );
}

/** Fetches the signed-in family profile and list of elders. */
export function getFamilyDashboard(): Promise<
  ClientResult<FamilyDashboardData>
> {
  return requestContract("/api/family", { method: "GET" }, FamilyDashboardSchema);
}

/** Adds an unpaired parent/elder profile to the current family. */
export function addFamilyElder(input: {
  displayName: string;
  language: Lang;
}): Promise<ClientResult<FamilyElderSummary>> {
  return requestContract(
    "/api/family/elders",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    FamilyElderSchema
  );
}

/** Generates a 10-minute pairing QR payload and 3-word code for an elder. */
export function createPairingCode(
  elderId: string
): Promise<ClientResult<PairCreateResponse>> {
  return requestContract(
    "/api/pair",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ elderId }),
    },
    PairCreateResponseSchema
  );
}

/** Claims a 3-word pairing code on the elder's phone and sets the bb_elder cookie. */
export function claimPairingCode(
  wordCode: string
): Promise<ClientResult<PairClaimResponse>> {
  return requestContract(
    "/api/pair/claim",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wordCode }),
    },
    PairClaimResponseSchema
  );
}

/** Checks if the current browser holds a valid paired elder phone session. */
export function getElderMe(): Promise<ClientResult<ElderMeData>> {
  return requestContract("/api/elder/me", { method: "GET" }, ElderMeSchema);
}

/** Revokes an elder phone's access immediately. */
export function revokeFamilyElder(
  elderId: string
): Promise<ClientResult<{ ok: true }>> {
  return requestContract(
    `/api/family/elders/${encodeURIComponent(elderId)}/revoke`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    },
    OkResponseSchema
  );
}

/** Deletes an elder profile and all associated pairing codes. */
export function deleteFamilyElder(
  elderId: string
): Promise<ClientResult<{ ok: true }>> {
  return requestContract(
    `/api/family/elders/${encodeURIComponent(elderId)}`,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    },
    OkResponseSchema
  );
}

/** Fetches the paired family's latest 50 alerts newest-first. */
export function getFamilyAlerts(): Promise<ClientResult<AlertView[]>> {
  return requestContract(
    "/api/alerts",
    { method: "GET" },
    z.array(AlertViewSchema)
  );
}

/** Marks a family alert as seen. */
export function markAlertSeen(
  alertId: string
): Promise<ClientResult<{ ok: true }>> {
  return requestContract(
    `/api/alerts/${encodeURIComponent(alertId)}/seen`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    },
    OkResponseSchema
  );
}
