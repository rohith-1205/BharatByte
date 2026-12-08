/**
 * Shared Zod v4 contracts for elder help and scam alerts sent to paired family members.
 */
import { z } from "zod";

export const AlertKindSchema = z.enum(["help", "scam"]);

export const AlertCreateSchema = z.object({
  kind: AlertKindSchema,
  guideId: z.string().min(1).optional(),
  stepId: z.string().min(1).optional(),
});

export const AlertViewSchema = z.object({
  id: z.string().min(1),
  elderName: z.string().trim().min(1),
  kind: AlertKindSchema,
  summary: z.string().trim().min(1),
  createdAt: z.iso.datetime({ offset: true }),
  seen: z.boolean(),
});

export type AlertKind = z.infer<typeof AlertKindSchema>;
export type AlertCreate = z.infer<typeof AlertCreateSchema>;
export type AlertView = z.infer<typeof AlertViewSchema>;
