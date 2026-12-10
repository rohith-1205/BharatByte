/**
 * Unit tests for lib/questionLang.ts.
 * Covers Tamil script, Devanagari script, Tanglish & Hinglish markers (2+ hits),
 * fallback to app language for plain English or ambiguous input, and STT override.
 */
import { describe, expect, it } from "vitest";
import { detectQuestionLang } from "@/lib/questionLang";

describe("detectQuestionLang", () => {
  it("detects Tamil and Devanagari script questions directly", () => {
    expect(detectQuestionLang("இதை எப்படி அனுப்புவது?", "en")).toBe("ta");
    expect(detectQuestionLang("मुझे गाड़ी बुक करनी है", "en")).toBe("hi");
  });

  it("detects Tanglish and Hinglish when 2 or more markers match", () => {
    expect(detectQuestionLang("swiggy la eppadi order pannuvathu", "en")).toBe(
      "ta"
    );
    expect(detectQuestionLang("payment kaise karna hai", "en")).toBe("hi");
  });

  it("returns the fallback language on plain English or single-marker text", () => {
    expect(detectQuestionLang("how do I pay now", "en")).toBe("en");
    expect(detectQuestionLang("how do I pay now", "hi")).toBe("hi");
    // Only 1 marker is not enough to switch language
    expect(detectQuestionLang("eppadi button", "en")).toBe("en");
  });

  it("prefers the STT-reported language over text heuristics when provided", () => {
    expect(detectQuestionLang("order payment", "en", "ta")).toBe("ta");
    expect(detectQuestionLang("order payment", "en", "hi")).toBe("hi");
  });
});
