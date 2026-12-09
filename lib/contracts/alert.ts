/**
 * Shared Zod v4 contracts for elder help, scam, and "teach me" alerts sent to paired
 * family members. Backward compatible with callers omitting reason; strips unknown fields.
 * Only "teach" alerts may carry requestText (checked in POST /api/alerts).
 */
import { z } from "zod";

export const AlertKindSchema = z.enum(["help", "scam", "teach"]);

export const SafetyReasonSchema = z.enum([
  "otp_pin",
  "remote_app",
  "money_pressure",
]);

export const AlertCreateSchema = z.object({
  kind: AlertKindSchema,
  reason: SafetyReasonSchema.optional(),
  guideId: z.string().min(1).optional(),
  stepId: z.string().min(1).optional(),
  // What the elder asked to learn (teach alerts only): 1-80 characters.
  requestText: z.string().trim().min(1).max(80).optional(),
});

export const AlertViewSchema = z.object({
  id: z.string().min(1),
  elderName: z.string().trim().min(1),
  kind: AlertKindSchema,
  reason: SafetyReasonSchema.optional(),
  // Optional so older servers/tests without these fields still validate.
  elderId: z.string().min(1).optional(),
  requestText: z.string().min(1).optional(),
  summary: z.string().trim().min(1),
  createdAt: z.iso.datetime({ offset: true }),
  seen: z.boolean(),
});

export type AlertKind = z.infer<typeof AlertKindSchema>;
export type AlertSafetyReason = z.infer<typeof SafetyReasonSchema>;
export type AlertCreate = z.infer<typeof AlertCreateSchema>;
export type AlertView = z.infer<typeof AlertViewSchema>;
