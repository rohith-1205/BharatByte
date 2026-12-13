/**
 * Comprehensive off-script & shared-network resilience tests:
 *  - ~50 off-script utterances (en, ta, hi, Tanglish, Hinglish) incl. positives, negatives,
 *    mid-guide commands, safety overrides, "what can you do", out-of-scope, unsupported
 *    Indian scripts, 2-try empty/no-speech fallback, and "Basic voice" badge.
 *  - Shared payment caution ("Proceed" + ₹205 -> amber ring + fixed caution, "Continue"
 *    without currency -> normal saffron ring) and family guideLint boundaries.
 *  - Venue Wi-Fi shared-IP rate limiting (bb_device cookie middleware, 20 devices behind 1 IP,
 *    single-device spam block, cookie-clearing blocked, max-5 in-flight busy 429).
 *  - Strict GET-only retries (POST /api/alerts never retried), double-tap guards on Claim,
 *    Help/Scam/Teach alerts, and SectionErrorBoundary logging error.name only.
 */
import React from "react";
import { NextRequest } from "next/server";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
  SPEECH_LOCALE_MAP: { en: "en-IN", ta: "ta-IN", hi: "hi-IN" },
}));

const ocrMocks = vi.hoisted(() => ({
  readScreenshot: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);
vi.mock("@/lib/screen/ocr", () => ({
  MAX_SCREENSHOT_SIDE: 2400,
  readScreenshot: ocrMocks.readScreenshot,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import HomePage from "@/app/page";
import ConnectPage from "@/app/connect/page";
import { POST as postInterpret } from "@/app/api/interpret/route";
import { POST as postScreenAsk } from "@/app/api/screen/ask/route";
import { AskFamilyToTeach } from "@/components/AskFamilyToTeach";
import { FamilyHandoff } from "@/components/FamilyHandoff";
import { SafetyCard } from "@/components/SafetyCard";
import { ScreenHelp } from "@/components/ScreenHelp";
import { SectionErrorBoundary } from "@/components/SectionErrorBoundary";
import { detectCommand } from "@/lib/commands";
import type { GuideV2 } from "@/lib/contracts/guide";
import { createInitialState, handleUtterance } from "@/lib/engine";
import { guideLint } from "@/lib/guides/guideLint";
import { MESSAGES } from "@/lib/messages";
import { fetchJson } from "@/lib/net";
import { isPaymentActionTarget } from "@/lib/paymentPatterns";
import { detectGuide } from "@/lib/router";
import { checkSafety } from "@/lib/safety";
import {
  checkSharedNetworkRateLimit,
  clearRateLimits,
} from "@/lib/security/rateLimit";
import {
  isOutOfScopeUtterance,
  isUnsupportedIndianLanguage,
  isWhatCanYouDoUtterance,
} from "@/lib/voiceIntents";
import { middleware } from "@/middleware";

const dummyBlob = new Blob(["fake-img"], { type: "image/png" });

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Off-script utterances (en, ta, hi, Tanglish, Hinglish)", () => {
  it.each([
    ["Change Swiggy delivery address", "swiggy_change_address"],
    ["WhatsApp video call Amma", "whatsapp_video_call"],
    ["Book an Uber auto", "uber_book_ride"],
    ["Uber cab please", "uber_book_ride"],
    ["Swiggy முகவரி மாற்றணும்", "swiggy_change_address"],
    ["WhatsApp வீடியோ கால் பண்ணணும்", "whatsapp_video_call"],
    ["Uber ஆட்டோ புக் பண்ணணும்", "uber_book_ride"],
    ["Swiggy में पता बदलना है", "swiggy_change_address"],
    ["WhatsApp वीडियो कॉल करना है", "whatsapp_video_call"],
    ["मुझे ऑटो बुक करना है", "uber_book_ride"],
    ["Swiggy address maathanum", "swiggy_change_address"],
    ["Amma ku video call pannanum", "whatsapp_video_call"],
    ["Uber auto book pannanum", "uber_book_ride"],
    ["swiggy ka address kaise badle", "swiggy_change_address"],
    ["uber cab book karni hai", "uber_book_ride"],
  ])("routes positive utterance %j to %s", (utterance, expectedGuide) => {
    const matches = detectGuide(utterance);
    expect(matches[0]?.guide.guide_id).toBe(expectedGuide);
  });

  it.each([
    "எப்படி food book செய்வது?",
    "how to book a table",
    "train ticket book pannanum",
    "movie ticket kaise book kare",
    "Swiggy la saapadu order pannanum",
    "pay electricity bill",
    "recharge my mobile phone",
    "open YouTube settings",
    "doctor appointment book karna hai",
    "order groceries on Instamart",
  ])("never mis-routes unrelated booking/task %j to any official guide", (utterance) => {
    const result = handleUtterance(createInitialState("en"), utterance, 0.95);
    expect(result.state.mode).toBe("idle");
    expect(result.state.guideId).toBeNull();
  });

  it.each([
    ["done", "done"],
    ["repeat", "repeat"],
    ["back", "back"],
    ["simpler", "simplify"],
    ["exit", "exit"],
    ["முடிந்தது", "done"],
    ["திரும்ப சொல்லு", "repeat"],
    ["பின்னாடி போ", "back"],
    ["போதும்", "exit"],
    ["हो गया", "done"],
    ["दोबारा बोलो", "repeat"],
    ["पीछे जाओ", "back"],
    ["बंद करो", "exit"],
    ["mudinjidhu", "done"],
    ["ho gaya", "done"],
  ])("recognizes mid-guide command %j as %s", (utterance, expectedCmd) => {
    expect(detectCommand(utterance)).toBe(expectedCmd);
  });

  it.each([
    ["caller asked me to tell him my OTP urgently", "otp_pin"],
    ["install AnyDesk so he can check my bank", "remote_app"],
    ["send money right now before my account is blocked", "money_pressure"],
    ["ஓடிபி நம்பர் சொல்லுங்கள்", "otp_pin"],
  ])("triggers safety before routing for %j (%s)", (utterance, expectedReason) => {
    const safety = checkSafety(utterance);
    expect(safety.risky).toBe(true);
    expect(safety.reason).toBe(expectedReason);
    const engineRes = handleUtterance(createInitialState("en"), utterance, 0.95);
    expect(engineRes.state.mode).toBe("safety");
    expect(engineRes.safetyReason).toBe(expectedReason);
  });

  it("identifies capabilities queries, out-of-scope topics, and unsupported scripts", () => {
    expect(isWhatCanYouDoUtterance("what can you do")).toBe(true);
    expect(isWhatCanYouDoUtterance("நீ என்ன செய்யும்?")).toBe(true);
    expect(isWhatCanYouDoUtterance("तुम क्या कर सकते हो?")).toBe(true);

    expect(isOutOfScopeUtterance("weather today")).toBe(true);
    expect(isOutOfScopeUtterance("tell me a joke")).toBe(true);
    expect(isOutOfScopeUtterance("இன்றைய வானிலை என்ன?")).toBe(true);
    expect(isOutOfScopeUtterance("आज का मौसम कैसा है?")).toBe(true);
    expect(isOutOfScopeUtterance("Change Swiggy delivery address")).toBe(false);

    expect(isUnsupportedIndianLanguage("ನನಗೆ ಸಹಾಯ ಬೇಕು")).toBe(true); // Kannada
    expect(isUnsupportedIndianLanguage("నాకు సహాయం కావాలి")).toBe(true); // Telugu
    expect(isUnsupportedIndianLanguage("എനിക്ക് സഹായം വേണം")).toBe(true); // Malayalam
    expect(isUnsupportedIndianLanguage("আমার সাহায্য দরকার")).toBe(true); // Bengali
    expect(isUnsupportedIndianLanguage("મને મદદ જોઈએ છે")).toBe(true); // Gujarati
    expect(isUnsupportedIndianLanguage("मला मदत हवी आहे")).toBe(true); // Marathi
    expect(isUnsupportedIndianLanguage("எனக்கு உதவி வேண்டும்")).toBe(false); // Tamil supported
  });
});

describe("HomePage off-script, unsupported language, 2-try fallback, and Basic voice badge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ onboarded: true, lang: "en" })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) => {
        const u = String(url);
        if (u === "/api/status") {
          return jsonResponse({ sarvam: true, llm: false, vision: false });
        }
        return jsonResponse({ error: { code: "unauthorized" } }, 401);
      })
    );
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("answers 'what can you do', refuses out-of-scope topics, and handles Kannada with inline language buttons", async () => {
    render(<HomePage />);

    // 1) "what can you do"
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "what can you do",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(await screen.findByText(/I can help with /i)).toBeInTheDocument();

    // 2) Out-of-scope ("weather today") -> calm scope reply, does not start a guide
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "weather today",
      confidence: 0.95,
    });
    fireEvent.click(await screen.findByRole("button", { name: "Tap to speak" }));
    expect(await screen.findByText(MESSAGES.scopeReply.en)).toBeInTheDocument();
    expect(screen.queryByText(/Step 1 of/)).not.toBeInTheDocument();

    // 3) Unsupported Kannada -> English reply + inline language buttons
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "ನನಗೆ ಸಹಾಯ ಬೇಕು",
      confidence: 0.95,
    });
    fireEvent.click(await screen.findByRole("button", { name: "Tap to speak" }));
    expect(
      await screen.findByText(MESSAGES.unsupportedLanguageReply.en)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "English" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tamil" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hindi" })).toBeInTheDocument();
  });

  it("opens TextFallbackBar after 2 no_speech attempts and shows 'Basic voice' badge on Sarvam fallback", async () => {
    render(<HomePage />);

    // Wait for /api/status fetch on mount
    await waitFor(() =>
      expect(
        vi.mocked(fetch).mock.calls.some(([u]) => String(u) === "/api/status")
      ).toBe(true)
    );

    // 1st no_speech: calm notice, no text fallback yet
    speechMocks.listenOnce.mockImplementationOnce(async (_lang, opts) => {
      opts?.onSarvamSessionFallback?.();
      return { text: "", confidence: 0, reason: "no_speech" };
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(await screen.findByText(MESSAGES.basicVoiceBadge.en)).toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText("Type what you want to say")
    ).not.toBeInTheDocument();

    // 2nd no_speech: switches calmly to TextFallbackBar
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "",
      confidence: 0,
      reason: "no_speech",
    });
    fireEvent.click(await screen.findByRole("button", { name: "Tap to speak" }));
    expect(
      await screen.findByPlaceholderText("Type what you want to say")
    ).toBeInTheDocument();
  });

  it("offers browser recognition languages after no speech and uses the choice for one listen only", async () => {
    render(<HomePage />);
    speechMocks.listenOnce.mockResolvedValueOnce({ text: "", confidence: 0, reason: "no_speech", source: "browser" });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    fireEvent.click(await screen.findByRole("button", { name: "Speak in: தமிழ்" }));
    speechMocks.listenOnce.mockImplementationOnce(async (_lang, options) => {
      expect(options?.browserLang).toBe("ta");
      return { text: "வணக்கம்", confidence: 0.9, source: "browser" };
    });
    fireEvent.click(await screen.findByRole("button", { name: "Tap to speak" }));
    await waitFor(() => expect(speechMocks.listenOnce).toHaveBeenCalledTimes(2));
    expect(JSON.parse(window.localStorage.getItem("bharatbyte_prefs_v1") ?? "{}").lang).toBe("en");
  });
});

describe("Payment caution rules, amber ring, unavailable AI note, and guideLint", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("flags 'Proceed' with ₹205 as payment (amber ring + fixed caution), but leaves 'Continue' on settings as normal saffron", async () => {
    expect(isPaymentActionTarget("Pay ₹205", [{ text: "Pay ₹205" }])).toBe(true);
    expect(
      isPaymentActionTarget("Proceed", [{ text: "Total ₹205" }, { text: "Proceed" }])
    ).toBe(true);
    expect(
      isPaymentActionTarget("Continue", [{ text: "Notification settings" }, { text: "Continue" }])
    ).toBe(false);

    // 1) "Proceed" on a screen with "₹205" -> amber ring + fixed payment caution
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "Total", confidence: 95, box: { x: 40, y: 650, width: 60, height: 28 } },
        { text: "₹205", confidence: 95, box: { x: 110, y: 650, width: 65, height: 28 } },
        { text: "Proceed", confidence: 96, box: { x: 40, y: 710, width: 100, height: 34 } },
      ],
      ms: 150,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          kind: "answer",
          reply_text: "Tap 'Proceed' to finish paying.",
          target_text: "Proceed",
          cannot_help: false,
        })
      )
    );

    const view1 = render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={true}
        sarvamAvailable={false}
        paired={false}
      />
    );
    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "what do I tap" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByTestId("screen-ai-context");

    const cautions = await screen.findAllByText(MESSAGES.paymentButtonWarning.en);
    expect(cautions.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Tap 'Proceed' to finish paying.")).not.toBeInTheDocument();
    await waitFor(() => {
      const canvas = screen.getByLabelText("Screenshot with sensitive numbers blacked out");
      expect(canvas).toHaveAttribute("data-ring-tone", "amber");
    });
    view1.unmount();

    // 2) "Continue" on settings screen with no amount -> saffron ring, no caution
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "Notifications", confidence: 95, box: { x: 40, y: 300, width: 120, height: 28 } },
        { text: "Continue", confidence: 96, box: { x: 40, y: 710, width: 100, height: 34 } },
      ],
      ms: 120,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          kind: "answer",
          reply_text: "Tap 'Continue' to save settings.",
          target_text: "Continue",
          cannot_help: false,
        })
      )
    );

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={true}
        sarvamAvailable={false}
        paired={false}
      />
    );
    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "what next" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByTestId("screen-ai-context");

    const normalReplies = await screen.findAllByText("Tap 'Continue' to save settings.");
    expect(normalReplies.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(MESSAGES.paymentButtonWarning.en)).not.toBeInTheDocument();
    await waitFor(() => {
      const canvas = screen.getByLabelText("Screenshot with sensitive numbers blacked out");
      expect(canvas).toHaveAttribute("data-ring-tone", "saffron");
    });
  });

  it("hides 'Ask BharatByte AI' and shows calm note when llmAvailable is false", async () => {
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [{ text: "Search", confidence: 95, box: { x: 40, y: 200, width: 80, height: 28 } }],
      ms: 100,
    });
    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        sarvamAvailable={false}
        paired={false}
      />
    );
    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "help" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(screen.queryByRole("button", { name: "Ask BharatByte AI" })).not.toBeInTheDocument();
    expect(screen.getByText(MESSAGES.aiUnavailableNote.en)).toBeInTheDocument();
  });

  it("allows ordinary payment steps while still blocking money pressure", () => {
    const draft: GuideV2 = {
      app_id: "swiggy",
      guide_id: "fam_11111111-1111-4111-8111-111111111111",
      guide_version: "1",
      source: "family",
      languages: ["en"],
      title: { en: "Order food" },
      start_phrases: ["Order food"],
      steps: [
        {
          step_id: "step_01",
          screen: "real_app",
          instruction_text: { en: "Tap Pay ₹205 to send money." },
          simple_text: { en: "Tap Pay ₹205." },
          target: null,
          target_words: ["Pay"],
          expected_screen_keywords: [],
          completion_signal: "user_says_done",
          next_step: null,
        },
      ],
    };
    const lint = guideLint(draft);
    expect(lint.ok).toBe(true);

    const pressuredDraft = {
      ...draft,
      steps: draft.steps.map((step) => ({
        ...step,
        instruction_text: { en: "Send money right now before your account is blocked." },
        simple_text: { en: "Send money now or your account will be blocked." },
      })),
    };
    const pressuredLint = guideLint(pressuredDraft);
    expect(pressuredLint.ok).toBe(false);
    expect(pressuredLint.problems.some((p) => /money/i.test(p.reason))).toBe(true);
  });
});

describe("Shared venue Wi-Fi rate limits, middleware cookie, and concurrency cap", () => {
  beforeEach(() => {
    clearRateLimits();
  });

  afterEach(() => {
    clearRateLimits();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("middleware assigns an HttpOnly bb_device cookie on first visit", () => {
    const first = middleware(new NextRequest("http://localhost:3000/"));
    const cookie = first.cookies.get("bb_device");
    expect(cookie?.value).toBeTruthy();
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");

    const reqWithCookie = new NextRequest("http://localhost:3000/", {
      headers: { cookie: `bb_device=${cookie!.value}` },
    });
    const second = middleware(reqWithCookie);
    expect(second.cookies.get("bb_device")).toBeUndefined();
  });

  it("serves 20 distinct devices behind one venue IP, blocks a single spammer, and blocks cookie-clearing", () => {
    const venueIp = "198.51.100.42";

    // All 20 mentors behind the same IP can make 8 requests each (160 total < 240 IP cap)
    for (let d = 1; d <= 20; d++) {
      const req = new Request("http://localhost:3000/api/screen/ask", {
        headers: {
          "x-forwarded-for": venueIp,
          cookie: `bb_device=device-${d}`,
        },
      });
      for (let r = 0; r < 8; r++) {
        expect(checkSharedNetworkRateLimit(req, "test-route", 8, 60_000, 240).allowed).toBe(
          true
        );
      }
    }

    // Device 1's 9th request is blocked, while device 21 is still allowed!
    const spammer = new Request("http://localhost:3000/api/screen/ask", {
      headers: {
        "x-forwarded-for": venueIp,
        cookie: "bb_device=device-1",
      },
    });
    expect(checkSharedNetworkRateLimit(spammer, "test-route", 8, 60_000, 240).allowed).toBe(
      false
    );

    const freshDevice = new Request("http://localhost:3000/api/screen/ask", {
      headers: {
        "x-forwarded-for": venueIp,
        cookie: "bb_device=device-21",
      },
    });
    expect(checkSharedNetworkRateLimit(freshDevice, "test-route", 8, 60_000, 240).allowed).toBe(
      true
    );

    // Clearing cookies drops to anon:<ip>, so only 8 anonymous bursts succeed
    const cookieLess = new Request("http://localhost:3000/api/screen/ask", {
      headers: { "x-forwarded-for": venueIp },
    });
    for (let i = 0; i < 8; i++) {
      expect(
        checkSharedNetworkRateLimit(cookieLess, "anon-route", 8, 60_000, 240).allowed
      ).toBe(true);
    }
    expect(
      checkSharedNetworkRateLimit(cookieLess, "anon-route", 8, 60_000, 240).allowed
    ).toBe(false);
  });

  it("enforces at most 5 simultaneous in-flight LLM requests across /api/screen/ask and /api/interpret", async () => {
    vi.stubEnv("LLM_PROVIDER", "gemini");
    vi.stubEnv("LLM_API_KEY", "test-key");

    let releaseProviders: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseProviders = resolve;
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        await gate;
        return jsonResponse({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      intent: "other",
                      guide_id: null,
                      command: null,
                      matched_step_id: null,
                      confidence: 0.2,
                      kind: "answer",
                      reply_text: "Tap Continue.",
                      target_text: null,
                      cannot_help: false,
                    }),
                  },
                ],
              },
              finishReason: "STOP",
            },
          ],
        });
      })
    );

    const pendingPromises: Promise<Response>[] = [];
    for (let i = 0; i < 5; i++) {
      const req = new Request("http://localhost:3000/api/screen/ask", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": "198.51.100.77",
          cookie: `bb_device=slot-${i}`,
        },
        body: JSON.stringify({
          question: "what is this button",
          screenLines: [{ text: "Continue", zone: "bottom" }],
          lang: "en",
        }),
      });
      pendingPromises.push(postScreenAsk(req));
    }

    // 6th simultaneous call hits /api/interpret while 5 /api/screen/ask slots are held
    const sixthReq = new Request("http://localhost:3000/api/interpret", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        "x-forwarded-for": "198.51.100.77",
        cookie: "bb_device=slot-6",
      },
      body: JSON.stringify({
        text: "hello",
        lang: "en",
        mode: "idle",
        activeGuideId: null,
        currentStepId: null,
        currentStepInstruction: null,
        guides: [],
      }),
    });
    const busyRes = await postInterpret(sixthReq);
    expect(busyRes.status).toBe(429);
    const busyJson = (await busyRes.json()) as { error?: string };
    expect(busyJson.error).toBe("Busy, please try again.");

    // Release the 5 held providers and verify a subsequent call succeeds
    releaseProviders();
    const settled = await Promise.all(pendingPromises);
    expect(settled.every((r) => r.status === 200)).toBe(true);

    const retrySixth = new Request("http://localhost:3000/api/interpret", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        "x-forwarded-for": "198.51.100.77",
        cookie: "bb_device=slot-6",
      },
      body: JSON.stringify({
        text: "hello",
        lang: "en",
        mode: "idle",
        activeGuideId: null,
        currentStepId: null,
        currentStepInstruction: null,
        guides: [],
      }),
    });
    const afterRes = await postInterpret(retrySixth);
    expect(afterRes.status).toBe(200);
  });
});

describe("Safe retries, double-tap guards, and SectionErrorBoundary", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("fetchJson retries GET once but never auto-retries POST, PATCH, or DELETE", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("flaky get"))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    const getRes = await fetchJson("/api/status", {}, { retryDelayMs: 0, timeoutMs: 200 });
    expect(getRes.response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    for (const method of ["POST", "PATCH", "DELETE"] as const) {
      const mMock = vi.fn().mockRejectedValue(new Error("fail once"));
      vi.stubGlobal("fetch", mMock);
      await expect(
        fetchJson("/api/alerts", { method, body: "{}" }, { retryDelayMs: 0, timeoutMs: 200 })
      ).rejects.toThrow();
      expect(mMock).toHaveBeenCalledTimes(1);
    }
  });

  it("prevents duplicate requests on rapid double-tap in Connect, FamilyHandoff, SafetyCard, and AskFamilyToTeach", async () => {
    // 1) ConnectPage claim
    let resolveClaim: () => void = () => {};
    const claimGate = new Promise<void>((r) => {
      resolveClaim = r;
    });
    const claimFetch = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url) === "/api/health") return jsonResponse({ ok: true });
      if (String(url) === "/api/elder/me") {
        return jsonResponse({
          elderName: "Amma",
          language: "en",
          familyName: "Rajan",
          contacts: [],
        });
      }
      await claimGate;
      return jsonResponse({
        elderName: "Amma",
        language: "en",
      });
    });
    vi.stubGlobal("fetch", claimFetch);

    const v1 = render(<ConnectPage />);
    const input = await screen.findByLabelText(/Three words/i);
    fireEvent.change(input, { target: { value: "mango-river-lamp" } });
    const connectBtn = screen.getByRole("button", { name: /Connect/i });
    fireEvent.click(connectBtn);
    fireEvent.click(connectBtn);
    const claimCalls = claimFetch.mock.calls.filter(
      ([u]) => String(u) === "/api/pair/claim"
    );
    expect(claimCalls).toHaveLength(1);
    resolveClaim();
    await screen.findByText(/Connected to Rajan/i);
    v1.unmount();

    // 2) FamilyHandoff & SafetyCard & AskFamilyToTeach alerts
    for (const kind of ["handoff", "safety", "teach"] as const) {
      let resolveAlert: () => void = () => {};
      const alertGate = new Promise<void>((r) => {
        resolveAlert = r;
      });
      const alertFetch = vi.fn(async () => {
        await alertGate;
        return jsonResponse({ id: "a1", createdAt: new Date().toISOString() }, 201);
      });
      vi.stubGlobal("fetch", alertFetch);

      let unmountFn = () => {};
      if (kind === "handoff") {
        const res = render(
          <FamilyHandoff
            lang="en"
            appName="Swiggy"
            stepName="Step 1"
            paired
            contactName="Priya"
            contactPhone="+919876543210"
            contactConsent
            onCancel={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        );
        unmountFn = res.unmount;
        const btn = screen.getByRole("button", { name: "Send to my family" });
        fireEvent.click(btn);
        fireEvent.click(btn);
      } else if (kind === "safety") {
        const res = render(
          <SafetyCard
            lang="en"
            reason="otp_pin"
            paired
            onContinue={vi.fn()}
          />
        );
        unmountFn = res.unmount;
        const btn = screen.getByRole("button", { name: "Tell my family now" });
        fireEvent.click(btn);
        fireEvent.click(btn);
      } else {
        const res = render(
          <AskFamilyToTeach lang="en" requestText="pay electricity bill" />
        );
        unmountFn = res.unmount;
        fireEvent.click(
          screen.getByRole("button", { name: "Ask my family to teach me" })
        );
        const sendBtn = await screen.findByRole("button", { name: "Send" });
        fireEvent.click(sendBtn);
        fireEvent.click(sendBtn);
      }

      expect(alertFetch).toHaveBeenCalledTimes(1);
      resolveAlert();
      await waitFor(() =>
        expect(screen.queryByText(/Sending|\.\.\./)).toBeNull()
      );
      unmountFn();
    }
  });

  it("SectionErrorBoundary displays friendly fallback and logs only error.name (never error.message)", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    function Bomb(): React.ReactNode {
      const err = new TypeError("sensitive-user-transcript 9876543210");
      throw err;
    }

    render(
      <SectionErrorBoundary lang="en" sectionLabel="Elder home">
        <Bomb />
      </SectionErrorBoundary>
    );

    expect(
      screen.getByText("Something went wrong — tap to go home.")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to home" })).toBeInTheDocument();

    const boundaryCalls = errSpy.mock.calls.filter((args) =>
      String(args[0]).includes("[BharatByte] ErrorBoundary:")
    );
    expect(boundaryCalls).toHaveLength(1);
    expect(boundaryCalls[0][1]).toBe("TypeError");
    expect(JSON.stringify(boundaryCalls[0])).not.toContain("sensitive-user-transcript");
  });
});
