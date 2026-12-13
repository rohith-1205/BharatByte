/**
 * Shared Zod v4 schema for Guide v2 (backward compatible with official guides
 * and strict validation rules for family-authored guides).
 */
import { z } from "zod";
import type { Lang } from "@/lib/types";

export const LangSchema = z.enum(["en", "ta", "hi"]);

/**
 * Partial multilingual text record used by Guide v2 so family guides only need
 * to supply their single chosen language while official guides provide all three.
 */
export const PartialLocalTextSchema = z
  .object({
    en: z.string().trim().min(1).optional(),
    ta: z.string().trim().min(1).optional(),
    hi: z.string().trim().min(1).optional(),
  })
  .strict();

export const GuideStepSchema = z.object({
  step_id: z.string().min(1),
  screen: z.string().min(1),
  target: z.string().min(1).nullable(),
  instruction_text: PartialLocalTextSchema,
  simple_text: PartialLocalTextSchema,
  expected_screen_keywords: z.array(z.string()),
  completion_signal: z.literal("user_says_done"),
  next_step: z.string().min(1).nullable(),
  target_words: z.array(z.string().trim().min(1)).optional().default([]),
});

export const GuideSchema = z
  .object({
    app_id: z.string().min(1),
    guide_id: z.string().min(1),
    guide_version: z.string().min(1),
    title: PartialLocalTextSchema,
    start_phrases: z.array(z.string()),
    steps: z.array(GuideStepSchema).min(1),
    source: z.enum(["official", "family"]).optional().default("official"),
    languages: z
      .array(LangSchema)
      .min(1)
      .optional()
      .default(["en", "ta", "hi"]),
    family_id: z.string().min(1).optional(),
    elder_id: z.string().min(1).optional(),
  })
  .superRefine((guide, ctx) => {
    const hasAnyTitle = Object.values(guide.title).some(
      (value) => typeof value === "string" && value.trim().length > 0
    );
    if (!hasAnyTitle) {
      ctx.addIssue({
        code: "custom",
        path: ["title"],
        message: "Guide title must contain at least one language entry.",
      });
    }

    if (guide.source === "official") {
      if (guide.family_id !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["family_id"],
          message: "family_id is only allowed on family guides.",
        });
      }
      if (guide.elder_id !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["elder_id"],
          message: "elder_id is only allowed on family guides.",
        });
      }

      const requiredLangs: Lang[] = ["en", "ta", "hi"];
      for (const lang of requiredLangs) {
        if (!guide.title[lang]) {
          ctx.addIssue({
            code: "custom",
            path: ["title", lang],
            message: `Official guide title must include '${lang}'.`,
          });
        }
      }

      guide.steps.forEach((step, index) => {
        for (const lang of requiredLangs) {
          if (!step.instruction_text[lang]) {
            ctx.addIssue({
              code: "custom",
              path: ["steps", index, "instruction_text", lang],
              message: `Official guide step '${step.step_id}' must include instruction_text.${lang}.`,
            });
          }
          if (!step.simple_text[lang]) {
            ctx.addIssue({
              code: "custom",
              path: ["steps", index, "simple_text", lang],
              message: `Official guide step '${step.step_id}' must include simple_text.${lang}.`,
            });
          }
        }
      });
      return;
    }

    // Family guide invariants: 1 language, 1-8 steps, target_words on every step.
    if (guide.languages.length !== 1) {
      ctx.addIssue({
        code: "custom",
        path: ["languages"],
        message: "Family guides must specify exactly one language.",
      });
    }

    if (guide.steps.length < 1 || guide.steps.length > 8) {
      ctx.addIssue({
        code: "custom",
        path: ["steps"],
        message: "Family guides must have between 1 and 8 steps.",
      });
    }

    const familyLang = guide.languages[0];
    guide.steps.forEach((step, index) => {
      if (guide.languages.length === 1 && familyLang) {
        if (!step.instruction_text[familyLang]) {
          ctx.addIssue({
            code: "custom",
            path: ["steps", index, "instruction_text", familyLang],
            message: `Family guide step '${step.step_id}' must include instruction_text.${familyLang}.`,
          });
        }
        if (!step.simple_text[familyLang]) {
          ctx.addIssue({
            code: "custom",
            path: ["steps", index, "simple_text", familyLang],
            message: `Family guide step '${step.step_id}' must include simple_text.${familyLang}.`,
          });
        }
      }

      if (step.target !== null && step.target_words.length < 1) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", index, "target_words"],
          message: `Family guide step '${step.step_id}' has a screen target but no target_words entry.`,
        });
      }
    });
  });

export type GuideStepV2 = z.infer<typeof GuideStepSchema>;
export type GuideV2 = z.infer<typeof GuideSchema>;

/**
 * Validates unknown JSON against GuideSchema and returns a typed GuideV2,
 * throwing an Error with readable field paths if validation fails.
 */
export function parseGuide(json: unknown): GuideV2 {
  const result = GuideSchema.safeParse(json);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const location =
          issue.path.length > 0 ? issue.path.join(".") : "guide";
        return `${location}: ${issue.message}`;
      })
      .join("; ");
    throw new Error(`Invalid guide: ${details}`);
  }
  return result.data;
}
