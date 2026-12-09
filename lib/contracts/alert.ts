/**
 * Shared Zod v4 contracts for elder help and scam alerts sent to paired family members.
 * Backward compatible with callers omitting reason; strips unknown extra fields.
 */
import { z } from "zod";

export const AlertKindSchema = z.enum(["help", "scam"]);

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
});

export const AlertViewSchema = z.object({
  id: z.string().min(1),
  elderName: z.string().trim().min(1),
  kind: AlertKindSchema,
  reason: SafetyReasonSchema.optional(),
  summary: z.string().trim().min(1),
  createdAt: z.iso.datetime({ offset: true }),
  seen: z.boolean(),
});

export type AlertKind = z.infer<typeof AlertKindSchema>;
export type AlertSafetyReason = z.infer<typeof SafetyReasonSchema>;
export type AlertCreate = z.infer<typeof AlertCreateSchema>;
export type AlertView = z.infer<typeof AlertViewSchema>;
