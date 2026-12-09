/**
 * Typed same-origin client helpers for an elder's paired phone (getMe, sendAlert).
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

const AlertCreatedSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string().min(1),
});

export type AlertCreatedData = z.infer<typeof AlertCreatedSchema>;

/** Checks whether this elder phone is paired to a family. */
export function getMe(): Promise<ClientResult<ElderMeData>> {
  return getElderMe();
}

/** Sends a structured help or scam alert to the paired family (never free text). */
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
    { method: "GET" },
    z.array(GuideSchema)
  );
}
