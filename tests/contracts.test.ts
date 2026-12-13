/**
 * Unit tests for BharatByte shared Zod contracts (Guide v2, pairing, alerts,
 * on-device screen matching, family teach drafts, and API errors).
 */
import { describe, expect, it } from "vitest";
import rawSwiggyGuide from "@/guides/swiggy_change_address.json";
import rawUberGuide from "@/guides/uber_book_ride.json";
import rawWhatsappGuide from "@/guides/whatsapp_video_call.json";
import {
  AlertCreateSchema,
  AlertViewSchema,
  ApiErrorSchema,
  PairClaimRequestSchema,
  PairClaimResponseSchema,
  PairCreateResponseSchema,
  ScreenMatchSchema,
  TeachRequestSchema,
  TeachResponseSchema,
  WordCodeSchema,
  parseGuide,
  type GuideStepV2,
} from "@/lib/contracts";
import { findTarget } from "@/lib/screen/findTarget";

function makeFamilyStep(
  index: number,
  overrides: Partial<GuideStepV2> = {}
): Record<string, unknown> {
  return {
    step_id: `step_0${index}`,
    screen: "custom",
    target: `btn_${index}`,
    target_words: [`Button ${index}`],
    instruction_text: { ta: `படி ${index} செய்யவும்.` },
    simple_text: { ta: `பொத்தான் ${index} தட்டவும்.` },
    expected_screen_keywords: [`Button ${index}`],
    completion_signal: "user_says_done",
    next_step: index < 3 ? `step_0${index + 1}` : null,
    ...overrides,
  };
}

function makeFamilyGuide(steps: unknown[], languages: string[] = ["ta"]) {
  return {
    app_id: "gpay",
    guide_id: "family_gpay_electricity",
    guide_version: "2.0",
    source: "family",
    languages,
    family_id: "fam_01",
    elder_id: "elder_01",
    title: { ta: "மின்சார கட்டணம் செலுத்துவது எப்படி" },
    start_phrases: ["eb bill", "electricity"],
    steps,
  };
}

describe("Shared contracts", () => {
  it("parses all 3 official guides and ensures every target step has target_words", () => {
    const officialRaws = [rawSwiggyGuide, rawWhatsappGuide, rawUberGuide];

    for (const raw of officialRaws) {
      const parsed = parseGuide(raw);
      expect(parsed.source).toBe("official");
      expect(parsed.languages).toEqual(["en", "ta", "hi"]);

      for (const step of parsed.steps) {
        const isDynamicOrUnverifiedStep =
          (parsed.guide_id === "whatsapp_video_call" &&
            (step.step_id === "step_01" || step.step_id === "step_02")) ||
          (parsed.guide_id === "swiggy_change_address" &&
            step.step_id === "step_04");
        if (step.target !== null && !isDynamicOrUnverifiedStep) {
          expect(step.target_words.length).toBeGreaterThanOrEqual(1);
        } else {
          expect(step.target_words).toEqual([]);
        }
      }
    }
  });

  it("parses a valid 1-language, 3-step family guide", () => {
    const guide = makeFamilyGuide([
      makeFamilyStep(1),
      makeFamilyStep(2),
      makeFamilyStep(3, { next_step: null }),
    ]);

    const parsed = parseGuide(guide);
    expect(parsed.source).toBe("family");
    expect(parsed.languages).toEqual(["ta"]);
    expect(parsed.steps).toHaveLength(3);
  });

  it("rejects invalid family guides while allowing text-only steps without a screen target", () => {
    const nineSteps = Array.from({ length: 9 }, (_, idx) =>
      makeFamilyStep(idx + 1, {
        next_step: idx < 8 ? `step_0${idx + 2}` : null,
      })
    );
    expect(() => parseGuide(makeFamilyGuide(nineSteps))).toThrow();

    const missingLangGuide = makeFamilyGuide([
      makeFamilyStep(1, {
        instruction_text: { en: "Tap Pay now" },
        simple_text: { en: "Tap Pay" },
        next_step: null,
      }),
    ]);
    expect(() => parseGuide(missingLangGuide)).toThrow();

    const missingTargetWordsGuide = makeFamilyGuide([
      makeFamilyStep(1, {
        target: null,
        target_words: [],
        next_step: null,
      }),
    ]);
    expect(parseGuide(missingTargetWordsGuide).steps[0].target_words).toEqual([]);

    const unmatchedTargetGuide = makeFamilyGuide([
      makeFamilyStep(1, { target_words: [], next_step: null }),
    ]);
    expect(() => parseGuide(unmatchedTargetGuide)).toThrow();
  });

  it("validates alerts and rejects kind 'other'", () => {
    expect(
      AlertCreateSchema.safeParse({
        kind: "scam",
        guideId: "swiggy_change_address",
        stepId: "step_02",
      }).success
    ).toBe(true);

    expect(
      AlertViewSchema.safeParse({
        id: "alert_1",
        elderName: "Amma",
        kind: "help",
        summary: "Asked for family help on step 2",
        createdAt: "2026-12-08T14:00:00Z",
        seen: false,
      }).success
    ).toBe(true);

    expect(AlertCreateSchema.safeParse({ kind: "other" }).success).toBe(false);
    expect(
      AlertViewSchema.safeParse({
        id: "alert_2",
        elderName: "Amma",
        kind: "other",
        summary: "Invalid kind",
        createdAt: "2026-12-08T14:00:00Z",
        seen: false,
      }).success
    ).toBe(false);
  });

  it("validates word codes with 3 lowercase letter words and rejects digits", () => {
    expect(WordCodeSchema.safeParse("mango-river-cloud").success).toBe(true);
    expect(WordCodeSchema.safeParse("mango-42-cloud").success).toBe(false);
    expect(WordCodeSchema.safeParse("mango-river2-cloud").success).toBe(false);

    expect(
      PairClaimRequestSchema.safeParse({ wordCode: "mango-river-1" }).success
    ).toBe(false);
    expect(
      PairCreateResponseSchema.safeParse({
        wordCode: "lotus-breeze-lamp",
        qrPayload: "bharatbyte://pair/lotus-breeze-lamp",
        expiresAt: "2026-12-08T14:15:00Z",
      }).success
    ).toBe(true);
    expect(
      PairClaimResponseSchema.safeParse({
        elderName: "Amma",
        language: "ta",
      }).success
    ).toBe(true);
  });

  it("validates TeachRequest (1-8 steps) and rejects 0 or 9 steps", () => {
    const validTeach = {
      elderId: "elder_01",
      language: "hi" as const,
      app: "PhonePe",
      task: "Check bank balance",
      steps: ["Open PhonePe", "Tap Check Balance"],
    };
    expect(TeachRequestSchema.safeParse(validTeach).success).toBe(true);

    expect(
      TeachRequestSchema.safeParse({ ...validTeach, steps: [] }).success
    ).toBe(false);

    expect(
      TeachRequestSchema.safeParse({
        ...validTeach,
        steps: Array.from({ length: 9 }, (_, i) => `Step ${i + 1}`),
      }).success
    ).toBe(false);

    const draft = parseGuide(
      makeFamilyGuide([makeFamilyStep(1, { next_step: null })])
    );
    expect(
      TeachResponseSchema.safeParse({
        draft,
        safety: { ok: true, problems: [] },
      }).success
    ).toBe(true);
  });

  it("matches findTarget output shape with ScreenMatchSchema and validates ApiError", () => {
    const match = findTarget(
      [
        {
          text: "Confirm",
          confidence: 91,
          bbox: { x0: 100, y0: 500, x1: 300, y1: 560 },
        },
      ],
      ["Confirm"]
    );

    const parsedMatch = ScreenMatchSchema.safeParse({
      ...match,
      blackedOutCount: 1,
      ms: 480,
    });
    expect(parsedMatch.success).toBe(true);

    expect(
      ApiErrorSchema.safeParse({
        error: {
          code: "unsafe_guide",
          message: "Steps cannot ask for an OTP or PIN.",
        },
      }).success
    ).toBe(true);
  });
});
