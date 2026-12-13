// @vitest-environment node
/**
 * Unit tests for Teach-it-once deterministic rule compiler (splitSteps, compileGuideFromRules),
 * pure safety linter (guideLint), and optional LLM tidy-up fallback & post-lint enforcement.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tidyGuideWithLLM } from "@/lib/guides/compileLLM";
import { compileGuideFromRules, splitSteps } from "@/lib/guides/compileRules";
import { guideLint } from "@/lib/guides/guideLint";
import type { Lang } from "@/lib/types";

function makeSingleStepGuide(
  lang: Lang,
  text: string,
  targetWords: string[] = ["Continue"]
) {
  return {
    app_id: "test_app",
    guide_id: "fam_test_1",
    guide_version: "1",
    source: "family" as const,
    languages: [lang],
    title: { [lang]: "Test Task" },
    start_phrases: ["Test Task"],
    steps: [
      {
        step_id: "step_01",
        screen: "real_app",
        target: null,
        instruction_text: { [lang]: text },
        simple_text: { [lang]: text },
        expected_screen_keywords: [],
        completion_signal: "user_says_done" as const,
        next_step: null,
        target_words: targetWords,
      },
    ],
  };
}

describe("guideLint safety and structural checks", () => {
  it("rejects credential disclosure while allowing credential entry in family instructions", () => {
    const riskyCases: Array<{ lang: Lang; text: string }> = [
      { lang: "en", text: "Tell the caller your OTP" },
      { lang: "en", text: "Share your ATM PIN with the agent" },
      { lang: "en", text: "Read out your card CVV to customer care" },
      { lang: "en", text: "Send your account password to the caller" },
      { lang: "ta", text: "யாரிடமும் உங்கள் ஓடிபி எண்ணைப் பகிருங்கள்" },
      { lang: "ta", text: "Unga OTP sollu apram Submit press pannu" },
      { lang: "hi", text: "कॉलर को अपना ओटीपी बताइए" },
      { lang: "hi", text: "अपना पिन एजेंट को भेजें" },
    ];

    for (const c of riskyCases) {
      const result = guideLint(makeSingleStepGuide(c.lang, c.text, ["Submit"]));
      expect(result.ok, `Expected rejection for: ${c.text}`).toBe(false);
      expect(result.problems[0]?.reason).toBeTruthy();
    }

    for (const item of [
      { lang: "en" as const, text: "Enter the OTP in the official app to continue" },
      { lang: "en" as const, text: "Review the payment amount before tapping Pay" },
      { lang: "ta" as const, text: "அதிகாரப்பூர்வ செயலியில் ஓடிபி உள்ளிடவும்" },
      { lang: "hi" as const, text: "आधिकारिक ऐप में ओटीपी दर्ज करें" },
    ]) {
      const result = guideLint(makeSingleStepGuide(item.lang, item.text, ["Continue"]));
      expect(result.ok, `Expected acceptance for: ${item.text}`).toBe(true);
    }
  });

  it("rejects payment/money transfers, remote apps, links, phone numbers, bad lengths, and 9 steps", () => {
    const blocked: Array<{ lang: Lang; text: string; targetWords?: string[] }> =
      [
        { lang: "en", text: "Tap Pay and send money now" },
        { lang: "en", text: "Transfer money now to avoid account closure" },
      { lang: "ta", text: "உடனே பணம் அனுப்பு" },
        { lang: "hi", text: "अभी पैसे भेजो वरना खाता बंद हो जाएगा" },
        { lang: "en", text: "Install AnyDesk and share code" },
        { lang: "en", text: "Download TeamViewer QuickSupport" },
        { lang: "en", text: "Open https://example.com to verify" },
        { lang: "en", text: "Tap the link inside SMS message" },
        { lang: "en", text: "Open bit.ly/claim-now in browser" },
        { lang: "en", text: "Call 98765 43210 on your phone" },
        { lang: "en", text: "Call back this number immediately" },
        { lang: "en", text: "Ok", targetWords: ["Ok"] },
        { lang: "en", text: "a".repeat(201), targetWords: ["Next"] },
      ];

    for (const item of blocked) {
      const result = guideLint(
        makeSingleStepGuide(item.lang, item.text, item.targetWords ?? ["Button"])
      );
      expect(result.ok, `Expected rejection for: ${item.text}`).toBe(false);
      expect(result.problems.length).toBeGreaterThan(0);
    }

    expect(
      guideLint(
        makeSingleStepGuide("en", "Open the app and choose your destination", [])
      ).ok
    ).toBe(true);

    // 9-step guide must be rejected
    const nineSteps = Array.from({ length: 9 }, (_, idx) => ({
      step_id: `step_0${idx + 1}`,
      screen: "real_app",
      target: null,
      instruction_text: { en: `Tap Search step ${idx + 1}` },
      simple_text: { en: `Tap Search step ${idx + 1}` },
      expected_screen_keywords: [],
      completion_signal: "user_says_done" as const,
      next_step: idx < 8 ? `step_0${idx + 2}` : null,
      target_words: ["Search"],
    }));
    const nineResult = guideLint({
      app_id: "youtube",
      guide_id: "fam_nine",
      guide_version: "1",
      source: "family",
      languages: ["en"],
      title: { en: "Nine steps" },
      start_phrases: ["Nine steps"],
      steps: nineSteps,
    });
    expect(nineResult.ok).toBe(false);
    expect(nineResult.problems.some((p) => /more than 8 steps/i.test(p.reason))).toBe(true);
  });

  it("accepts a safe Tamil YouTube guide and a safe Hindi WhatsApp guide", () => {
    const tamilYoutube = compileGuideFromRules({
      elderId: "elder-1",
      language: "ta",
      app: "YouTube",
      task: "பாடல் தேடுவது",
      steps: [
        "முதலில் YouTube செயலியைத் திறக்கவும்",
        "மேலே உள்ள Search பொத்தானைத் தட்டவும்",
        "வீடியோவில் Play பொத்தானைத் தட்டவும்",
      ],
    });
    expect(guideLint(tamilYoutube)).toEqual({ ok: true, problems: [] });

    const hindiWhatsapp = compileGuideFromRules({
      elderId: "elder-2",
      language: "hi",
      app: "WhatsApp",
      task: "बेटे को वीडियो कॉल करना",
      steps: [
        "पहले WhatsApp खोलें",
        "बेटे की Chat पर टैप करें",
        "ऊपर 'Video Call' बटन दबाएँ",
      ],
    });
    expect(guideLint(hindiWhatsapp)).toEqual({ ok: true, problems: [] });
  });
});

describe("compileRules", () => {
  it("splits dictated text on newlines, numbers, 'then', 'apram', and 'phir'", () => {
    const dictated = `
      1. Open YouTube
      2) mela irukkura Search-a thodunga apram type Tamil songs
      then tap Search button phir tap the first Video
    `;
    const parts = splitSteps(dictated);
    expect(parts).toEqual([
      "Open YouTube",
      "mela irukkura Search-a thodunga",
      "type Tamil songs",
      "tap Search button",
      "tap the first Video",
    ]);
  });

  it("splits dictated text on every comma and full stop", () => {
    const dictated =
      "Open the Zomato app, search for the restaurant, select the dish you like. add to cart, proceed for payment.";
    expect(splitSteps(dictated)).toEqual([
      "Open the Zomato app",
      "search for the restaurant",
      "select the dish you like",
      "add to cart",
      "proceed for payment",
    ]);
    expect(splitSteps("WhatsApp திறங்கள், Video அழுத்துங்கள்। फिर Call दबाइए")).toEqual([
      "WhatsApp திறங்கள்",
      "Video அழுத்துங்கள்",
      "Call दबाइए",
    ]);
  });

  it("extracts 'Search' from Tanglish sentences and redacts 4-8 digit numbers", () => {
    const guide = compileGuideFromRules({
      elderId: "elder-1",
      language: "ta",
      app: "YouTube",
      task: "Search video",
      steps: [
        "mela irukkura Search-a thodunga",
        "code 123456 podama 'Play' press pannunga",
      ],
      phrases: ["youtube search", "tamil song", "play video", "extra 1", "extra 2", "extra 3", "extra 4"],
    });

    expect(guide.source).toBe("family");
    expect(guide.languages).toEqual(["ta"]);
    expect(guide.guide_id).toMatch(/^fam_/);
    expect(guide.start_phrases.length).toBeLessThanOrEqual(8);
    expect(guide.steps[0].step_id).toBe("step_01");
    expect(guide.steps[0].next_step).toBe("step_02");
    expect(guide.steps[0].target).toBeNull();
    expect(guide.steps[0].screen).toBe("real_app");
    expect(guide.steps[0].target_words).toContain("Search");

    expect(guide.steps[1].instruction_text.ta).toContain("[REDACTED]");
    expect(guide.steps[1].instruction_text.ta).not.toContain("123456");
    expect(guide.steps[1].target_words).toContain("Play");
  });

  it("ignores action/filler words, suggests app name only on step 1, and preserves quoted words", () => {
    const guide = compileGuideFromRules({
      elderId: "elder-1",
      language: "ta",
      app: "YouTube",
      task: "Search song",
      steps: [
        "open YouTube",
        "பாட்டுப் பெயரை type பண்ணுங்க",
        "Tap 'Back' or Press Play inside YouTube App Screen",
      ],
    });

    // Step 1 suggests "YouTube"
    expect(guide.steps[0].target_words).toEqual(["YouTube"]);

    // Tamil + lowercase/Latin "type" suggests NO "type"
    expect(guide.steps[1].target_words).toEqual([]);

    // Step 3 keeps quoted 'Back' and button 'Play', skips Tap/Press/App/Screen and repeats no 'YouTube' on step 3
    expect(guide.steps[2].target_words).toEqual(["Back", "Play"]);
  });

  it("extracts button labels from spoken Tanglish steps without manual button-word entry", () => {
    const guide = compileGuideFromRules({
      elderId: "elder-1",
      language: "en",
      app: "Ixigo",
      task: "Book a flight",
      steps: [
        "Mudhalil Ixigo app-ai open pannunga.",
        "Neenga virumbura flight-ai select pannunga.",
      ],
    });

    expect(guide.steps[0].target_words).toContain("Ixigo");
    expect(guide.steps[1].target_words).toContain("flight");
    expect(guideLint(guide)).toEqual({ ok: true, problems: [] });
  });
});

describe("compileLLM", () => {
  const origKey = process.env.LLM_API_KEY;
  const origProvider = process.env.LLM_PROVIDER;

  beforeEach(() => {
    process.env.LLM_API_KEY = "test-key";
    process.env.LLM_PROVIDER = "gemini";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (origKey !== undefined) process.env.LLM_API_KEY = origKey;
    else delete process.env.LLM_API_KEY;
    if (origProvider !== undefined) process.env.LLM_PROVIDER = origProvider;
    else delete process.env.LLM_PROVIDER;
  });

  it("validates LLM JSON output and ensures unsafe LLM output is still caught by guideLint", async () => {
    const ruleDraft = compileGuideFromRules({
      elderId: "elder-1",
      language: "en",
      app: "YouTube",
      task: "Play music",
      steps: ["Tap Search button"],
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        steps: [
                          {
                            instruction_text: "Tell the caller your OTP and tap Submit",
                            simple_text: "Tell the caller OTP",
                            target_words: ["Submit"],
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
    );

    const tidied = await tidyGuideWithLLM(ruleDraft);
    expect(tidied.steps[0].instruction_text.en).toContain("OTP");
    // Caller safety linter must still block unsafe LLM suggestions
    const safety = guideLint(tidied);
    expect(safety.ok).toBe(false);
  });

  it("falls back to rule compiler draft on upstream errors or timeout", async () => {
    const ruleDraft = compileGuideFromRules({
      elderId: "elder-1",
      language: "en",
      app: "YouTube",
      task: "Play music",
      steps: ["Tap Search button"],
    });

    // Upstream HTTP 500 -> returns exact rule draft
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("boom", { status: 500 }))
    );
    const onErr = await tidyGuideWithLLM(ruleDraft);
    expect(onErr).toEqual(ruleDraft);

    // Timeout / AbortSignal -> returns exact rule draft
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          })
      )
    );
    const onTimeout = await tidyGuideWithLLM(ruleDraft, { timeoutMs: 15 });
    expect(onTimeout).toEqual(ruleDraft);
  });
});
