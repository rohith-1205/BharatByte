/**
 * Typed same-origin fetch client for BharatByte's family & elder pairing APIs.
 * Every response and error body is validated with lib/contracts Zod schemas, and
 * all mutating requests send Content-Type: application/json cleanly.
 * Network calls go through lib/net.ts fetchJson (8s timeout, safe retry rules).
 */
import { z } from "zod";
import { AlertViewSchema, type AlertView } from "@/lib/contracts/alert";
import {
  FamilyContactViewSchema,
  type FamilyContactView,
} from "@/lib/contracts/contacts";
import { ApiErrorSchema, type ApiErrorCode } from "@/lib/contracts/errors";
import {
  GuideSchema,
  GuideStepSchema,
  LangSchema,
  PartialLocalTextSchema,
  type GuideV2,
} from "@/lib/contracts/guide";
import {
  TeachSafetyProblemSchema,
  TeachSafetySchema,
  type TeachSafety,
  type TeachSafetyProblem,
} from "@/lib/contracts/teach";
import {
  PairClaimResponseSchema,
  PairCreateResponseSchema,
  type PairClaimResponse,
  type PairCreateResponse,
} from "@/lib/contracts/pairing";
import { fetchJson, NetError } from "@/lib/net";
import type { Lang } from "@/lib/types";

export type FamilyClientErrorCode = ApiErrorCode | "network_error" | "invalid_response";

export type ClientResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: FamilyClientErrorCode;
      message: string;
      status: number;
      problems?: TeachSafetyProblem[];
    };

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
  lastSeenAt: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  phoneConsentAt: z.string().nullable().optional(),
});

export type FamilyElderSummary = z.infer<typeof FamilyElderSchema>;

const FamilyDashboardSchema = z.object({
  family: FamilyIdentitySchema,
  // Login status; hasLogin false means an older family that still needs an email + password.
  account: z
    .object({ email: z.string().nullable(), hasLogin: z.boolean() })
    .optional(),
  elders: z.array(FamilyElderSchema),
});

export type FamilyDashboardData = z.infer<typeof FamilyDashboardSchema>;

const ElderMeSchema = z.object({
  elderName: z.string().min(1),
  language: LangSchema,
  familyName: z.string().min(1),
  pairedAt: z.string().nullable().optional(),
  contacts: z.array(FamilyContactViewSchema).optional(),
});

export type ElderMeData = z.infer<typeof ElderMeSchema>;

const FamilyContactsListSchema = z.object({
  contacts: z.array(FamilyContactViewSchema),
});

const ElderPhoneResponseSchema = z.object({
  id: z.string().min(1),
  phone: z.string().nullable(),
  phoneConsentAt: z.string().nullable(),
});

export type ElderPhoneUpdateData = z.infer<typeof ElderPhoneResponseSchema>;

const OkResponseSchema = z.object({
  ok: z.literal(true),
});

// Permissive compile draft schema (allows missing target_words before safety check fails).
const CompileDraftSchema = z.object({
  app_id: z.string().min(1),
  guide_id: z.string().min(1),
  guide_version: z.string().min(1),
  title: PartialLocalTextSchema,
  start_phrases: z.array(z.string()),
  steps: z.array(GuideStepSchema),
  source: z.enum(["official", "family"]).optional().default("family"),
  languages: z.array(LangSchema),
  family_id: z.string().optional(),
  elder_id: z.string().optional(),
});

const CompileGuideResponseSchema = z.object({
  draft: CompileDraftSchema,
  safety: TeachSafetySchema,
  aiDraft: z.boolean().optional(),
});

export interface CompileGuideResult {
  draft: GuideV2;
  safety: TeachSafety;
  /** True when the steps were drafted by AI and must be checked by the family. */
  aiDraft?: boolean;
}

const SaveGuideResponseSchema = z.object({
  id: z.string().min(1),
  guideId: z.string().min(1),
  version: z.number().int().min(1),
  status: z.enum(["published", "removed"]).optional(),
  guide: GuideSchema,
});

export type SaveGuideResponse = z.infer<typeof SaveGuideResponseSchema>;

const FamilyGuideVersionSchema = z.object({
  version: z.number().int().min(1),
  guideJson: GuideSchema,
  createdAt: z.string().min(1),
  approvedAt: z.string().min(1),
});

const FamilyGuideItemSchema = z.object({
  id: z.string().min(1),
  guideId: z.string().min(1),
  elderId: z.string().min(1),
  app: z.string().min(1),
  task: z.string().min(1),
  language: LangSchema,
  status: z.enum(["published", "removed"]),
  currentVersion: z.number().int().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  currentGuide: GuideSchema.nullable(),
  versions: z.array(FamilyGuideVersionSchema),
});

export type FamilyGuideItem = z.infer<typeof FamilyGuideItemSchema>;

export async function requestContract<T>(
  url: string,
  options: RequestInit,
  schema: z.ZodType<T>
): Promise<ClientResult<T>> {
  let response: Response;
  let body: unknown;
  try {
    // 8-second timeout; GET (and POST /api/alerts) retry once after 1 second.
    ({ response, body } = await fetchJson(url, options));
  } catch (error) {
    const timedOut = error instanceof NetError && error.kind === "timeout";
    return {
      ok: false,
      code: "network_error",
      message: timedOut
        ? "The server is taking too long. Please try again."
        : "Could not reach the server. Please try again.",
      status: 0,
    };
  }

  if (!response.ok) {
    const parsedErr = ApiErrorSchema.safeParse(body);
    if (parsedErr.success) {
      const rawProblems =
        body && typeof body === "object" && "problems" in body
          ? z.array(TeachSafetyProblemSchema).safeParse((body as { problems?: unknown }).problems)
          : null;
      return {
        ok: false,
        code: parsedErr.data.error.code,
        message: parsedErr.data.error.message,
        status: response.status,
        ...(rawProblems?.success ? { problems: rawProblems.data } : {}),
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

/** Older quick-create of a family WITHOUT a login (the UI now uses signUpFamily). */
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

/** Compiles steps or dictated text into a Guide v2 draft + safety check without saving. */
export function compileFamilyGuide(input: {
  elderId: string;
  language: Lang;
  app: string;
  task: string;
  steps?: string[];
  dictatedText?: string;
  phrases?: string[];
  tidyWithAI?: boolean;
  draftWithAI?: boolean;
}): Promise<ClientResult<CompileGuideResult>> {
  return requestContract(
    "/api/guides/compile",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    CompileGuideResponseSchema as unknown as z.ZodType<CompileGuideResult>
  );
}

/** Saves a compiled family guide as v1 (re-runs guideLint on the server). */
export function saveFamilyGuide(
  elderId: string,
  guide: GuideV2
): Promise<ClientResult<SaveGuideResponse>> {
  return requestContract(
    "/api/guides",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ elderId, guide }),
    },
    SaveGuideResponseSchema
  );
}

/** Saves an updated version of an existing family guide. */
export function saveFamilyGuideVersion(
  guideRowOrId: string,
  guide: GuideV2
): Promise<ClientResult<SaveGuideResponse>> {
  return requestContract(
    `/api/guides/${encodeURIComponent(guideRowOrId)}/versions`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guide }),
    },
    SaveGuideResponseSchema
  );
}

/** Copies a historical version as a new current version. */
export function restoreFamilyGuideVersion(
  guideRowOrId: string,
  version: number
): Promise<ClientResult<SaveGuideResponse>> {
  return requestContract(
    `/api/guides/${encodeURIComponent(guideRowOrId)}/restore`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version }),
    },
    SaveGuideResponseSchema
  );
}

/** Marks a family guide as removed so the elder phone no longer receives it. */
export function removeFamilyGuide(
  guideRowOrId: string
): Promise<ClientResult<{ ok: true }>> {
  return requestContract(
    `/api/guides/${encodeURIComponent(guideRowOrId)}`,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    },
    z.object({ ok: z.literal(true) })
  );
}

/** Lists all guides taught to a parent, including their version history. */
export function getFamilyGuides(
  elderId: string
): Promise<ClientResult<FamilyGuideItem[]>> {
  return requestContract(
    `/api/family/guides?elderId=${encodeURIComponent(elderId)}`,
    { method: "GET" },
    z.array(FamilyGuideItemSchema)
  );
}

/** Lists saved family contacts for the signed-in family dashboard. */
export function getFamilyContacts(): Promise<ClientResult<FamilyContactView[]>> {
  return requestContract(
    "/api/family/contacts",
    { method: "GET" },
    FamilyContactsListSchema
  ).then((res) => (res.ok ? { ok: true, data: res.data.contacts } : res));
}

/** Creates a new family contact (max 5 per family). */
export function createFamilyContact(input: {
  name: string;
  relation?: string | null;
  phone: string;
  whatsapp: boolean;
}): Promise<ClientResult<FamilyContactView>> {
  return requestContract(
    "/api/family/contacts",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    FamilyContactViewSchema
  );
}

/** Updates an existing family contact. */
export function updateFamilyContact(
  id: string,
  input: {
    name?: string;
    relation?: string | null;
    phone?: string;
    whatsapp?: boolean;
  }
): Promise<ClientResult<FamilyContactView>> {
  return requestContract(
    `/api/family/contacts/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    FamilyContactViewSchema
  );
}

/** Deletes a family contact. */
export function deleteFamilyContact(
  id: string
): Promise<ClientResult<{ ok: true }>> {
  return requestContract(
    `/api/family/contacts/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    },
    OkResponseSchema
  );
}

/** Saves or clears a parent's server-backed phone number with explicit consent. */
export function updateElderPhone(
  elderId: string,
  input: { phone: string | null; phoneConsent: boolean }
): Promise<ClientResult<ElderPhoneUpdateData>> {
  return requestContract(
    `/api/family/elders/${encodeURIComponent(elderId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    ElderPhoneResponseSchema
  );
}
