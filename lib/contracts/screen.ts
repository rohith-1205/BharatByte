/**
 * Shared Zod v4 contract for on-device screenshot OCR matching results.
 */
import { z } from "zod";

export const ScreenMatchStatusSchema = z.enum([
  "found",
  "multiple",
  "not_found",
  "no_text",
]);

export const ScreenBoxSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
});

export const ScreenMatchSchema = z.object({
  status: ScreenMatchStatusSchema,
  box: ScreenBoxSchema.optional(),
  confidence: z.number().min(0).max(100),
  blackedOutCount: z.number().int().nonnegative(),
  ms: z.number().nonnegative(),
});

export type ScreenMatchStatus = z.infer<typeof ScreenMatchStatusSchema>;
export type ScreenBox = z.infer<typeof ScreenBoxSchema>;
export type ScreenMatch = z.infer<typeof ScreenMatchSchema>;
