/**
 * Shared Zod v4 contracts for family-authored guide drafting and safety checking.
 */
import { z } from "zod";
import { GuideSchema, LangSchema } from "@/lib/contracts/guide";

export const TeachRequestSchema = z.object({
  elderId: z.string().min(1),
  language: LangSchema,
  app: z.string().trim().min(1),
  task: z.string().trim().min(1),
  steps: z.array(z.string().trim().min(1)).min(1).max(8),
});

export const TeachSafetyProblemSchema = z.object({
  stepIndex: z.number().int().nonnegative(),
  reason: z.string().min(1),
});

export const TeachSafetySchema = z.object({
  ok: z.boolean(),
  problems: z.array(TeachSafetyProblemSchema),
});

export const TeachResponseSchema = z.object({
  draft: GuideSchema,
  safety: TeachSafetySchema,
});

export type TeachRequest = z.infer<typeof TeachRequestSchema>;
export type TeachSafetyProblem = z.infer<typeof TeachSafetyProblemSchema>;
export type TeachSafety = z.infer<typeof TeachSafetySchema>;
export type TeachResponse = z.infer<typeof TeachResponseSchema>;
