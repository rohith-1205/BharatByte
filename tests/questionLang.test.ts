/**
 * Unit tests for lib/questionLang.ts.
 * Covers Tamil/Devanagari script, expanded Tanglish & Hinglish markers (strong single-hit
 * and weak multi-hit), tie breaking, plain English fallback, and STT "en" override.
 */
import { describe, expect, it } from "vitest";
import { detectQuestionLang } from "@/lib/questionLang";

describe("detectQuestionLang", () => {
  it("detects Tamil and Devanagari script questions directly", () => {
    expect(detectQuestionLang("இதை எப்படி அனுப்புவது?", "en")).toBe("ta");
    expect(detectQuestionLang("मुझे गाड़ी बुक करनी है", "en")).toBe("hi");
  });

  it("detects Tanglish and Hinglish across expanded strong and multi-word markers", () => {
    expect(detectQuestionLang("payment Eppadi seivathu", "en")).toBe("ta");
    expect(detectQuestionLang("Eppadi payment seivathu", "en")).toBe("ta");
    expect(detectQuestionLang("Mujhe payment karna chahta hai", "en")).toBe(
      "hi"
    );
    expect(detectQuestionLang("payment kaise kare", "en")).toBe("hi");
  });

  it("overrides sttLang 'en' when the text clearly contains Tamil or Hindi markers or script", () => {
    expect(detectQuestionLang("payment eppadi seivathu", "en", "en")).toBe(
      "ta"
    );
    expect(detectQuestionLang("payment kaise kare", "en", "en")).toBe("hi");
    expect(detectQuestionLang("இதை எப்படி செய்வது?", "en", "en")).toBe("ta");
  });

  it("returns the fallback language on plain English, single weak markers, or ties", () => {
    expect(detectQuestionLang("how do I pay", "en")).toBe("en");
    expect(detectQuestionLang("how do I pay", "hi")).toBe("hi");
    expect(detectQuestionLang("how do I pay", "ta")).toBe("ta");
    // A single weak marker without another marker stays on fallback.
    expect(detectQuestionLang("illa button", "en")).toBe("en");
    // Equal Tanglish and Hinglish hits tie -> fallback.
    expect(detectQuestionLang("eppadi kaise", "en")).toBe("en");
    // Higher count wins when both languages hit cleanly.
    expect(detectQuestionLang("eppadi venum kaise", "en")).toBe("ta");
  });

  it("follows script > Tanglish/Hinglish markers > Sarvam language > app language", () => {
    expect(detectQuestionLang("order payment", "en", "ta")).toBe("ta");
    expect(detectQuestionLang("order payment", "en", "hi")).toBe("hi");
    // Tanglish/Hinglish markers beat an inconsistent Sarvam language tag.
    expect(detectQuestionLang("swiggy-la address maathanum", "en", "hi")).toBe("ta");
    expect(detectQuestionLang("uber book karna hai", "ta", "en")).toBe("hi");
    expect(detectQuestionLang("address badalna hai", "en", "ta")).toBe("hi");
    expect(detectQuestionLang("pannunga kekkaranga irundhu", "en", null)).toBe("ta");
    // Script beats everything else.
    expect(detectQuestionLang("இதை மாற்று", "en", "hi")).toBe("ta");
  });
});
