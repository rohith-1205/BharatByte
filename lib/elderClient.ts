/**
 * Typed same-origin client helpers for an elder's paired phone (getMe, sendAlert, unpairElder).
 * All calls go through lib/net.ts fetchJson (8-second timeout; only GET retries once,
 * while POST/PATCH/DELETE never auto-retry).
 */
import { z } from "zod";
import type { AlertCreate } from "@/lib/contracts/alert";
import { GuideSchema, type GuideV2 } from "@/lib/contracts/guide";
import {
  getElderMe,
  requestContract,
  type ClientResult,
  type ElderMeData,
} from "@/lib/familyClient";
import { fetchJson } from "@/lib/net";

const AlertCreatedSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string().min(1),
});

export type AlertCreatedData = z.infer<typeof AlertCreatedSchema>;

/** Checks whether this elder phone is paired to a family. */
export function getMe(): Promise<ClientResult<ElderMeData>> {
  return getElderMe();
}

/** Sends a structured help, scam, or teach alert to the paired family. */
export function sendAlert(
  input: AlertCreate
): Promise<ClientResult<AlertCreatedData>> {
  return requestContract(
    "/api/alerts",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    AlertCreatedSchema
  );
}

/** Fetches the active published family guides assigned to this paired elder phone. */
export function getElderGuides(): Promise<ClientResult<GuideV2[]>> {
  return requestContract(
    "/api/elder/guides",
    { method: "GET", cache: "no-store" },
    z.array(GuideSchema)
  );
}

/** Disconnects this elder phone from the family on the server and clears the session cookie. */
export async function unpairElder(): Promise<
  { ok: true } | { ok: false; status: number; message: string }
> {
  try {
    const { response } = await fetchJson("/api/elder/unpair", {
      method: "POST",
    });
    if (response.status === 204 || response.ok) {
      return { ok: true };
    }
    return {
      ok: false,
      status: response.status,
      message: "Could not disconnect right now.",
    };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Could not reach the server.",
    };
  }
}
