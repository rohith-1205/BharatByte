/**
 * Shared Zod v4 contracts for elder-family pairing via 3-word hyphenated codes.
 * Word codes contain lowercase ASCII letters only (zero digits) so privacy redaction never alters them.
 */
import { z } from "zod";
import { LangSchema } from "@/lib/contracts/guide";

export const WORD_CODE_REGEX = /^[a-z]+-[a-z]+-[a-z]+$/;

export const WordCodeSchema = z
  .string()
  .regex(
    WORD_CODE_REGEX,
    "Word code must be 3 lowercase words joined by hyphens with letters only."
  );

export const PairCreateResponseSchema = z.object({
  wordCode: WordCodeSchema,
  qrPayload: z.string().min(1),
  expiresAt: z.iso.datetime({ offset: true }),
});

export const PairClaimRequestSchema = z.object({
  wordCode: WordCodeSchema,
});

export const PairClaimResponseSchema = z.object({
  elderName: z.string().trim().min(1),
  language: LangSchema,
});

export type PairCreateResponse = z.infer<typeof PairCreateResponseSchema>;
export type PairClaimRequest = z.infer<typeof PairClaimRequestSchema>;
export type PairClaimResponse = z.infer<typeof PairClaimResponseSchema>;
