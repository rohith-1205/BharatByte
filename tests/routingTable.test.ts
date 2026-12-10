/**
 * Comprehensive routing table & guard tests across detectGuide, handleUtteranceWithAssist,
 * isPlausibleGuideStart, suggestGuideForQuestion, Home (mic + text fallback), and /practice.
 * Verifies positives, negatives, false-start blocking on wrong LLM suggestions, and
 * active-guide multilingual commands ("done", "repeat", "back", "exit").
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import HomePage from "@/app/page";
import PracticePage from "@/app/practice/page";
import {
  buildGuideSummaries,
  createInitialState,
  handleUtterance,
  handleUtteranceWithAssist,
} from "@/lib/engine";
import { isPlausibleGuideStart } from "@/lib/guideGuard";
import { getGuideById, setFamilyGuides } from "@/lib/guides";
import { suggestGuideForQuestion } from "@/lib/guides/suggestForQuestion";
import { detectGuide } from "@/lib/router";
import type { GuideV2 } from "@/lib/contracts/guide";

function makeFamilyMusicGuide(): GuideV2 {
  return {
    app_id: "youtube",
    guide_id: "fam_youtube_song",
    guide_version: "1",
    source: "family",
    languages: ["en"],
    title: { en: "Play a song on YouTube" },
    start_phrases: ["Play a song on YouTube", "play a song"],
    steps: [
      {
        step_id: "step_01",
        screen: "real_app",
        target: null,
        target_words: ["Search"],
        expected_screen_keywords: ["Search"],
        instruction_text: { en: "Tap Search at the top." },
        simple_text: { en: "Tap Search." },
        completion_signal: "user_says_done",
        next_step: null,
      },
    ],
  };
}

function makeFakeInterpretOther() {
  return async () => ({
    intent: "other",
    guide_id: null,
    command: null,
    matched_step_id: null,
    confidence: 0.95,
  });
}

describe("Routing table, multi-word tightening, and LLM plausibility guard", () => {
  beforeEach(() => {
    localStorage.clear();
    setFamilyGuides([makeFamilyMusicGuide()]);
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true })
    );
  });

  afterEach(() => {
    cleanup();
    setFamilyGuides([]);
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("includes title and start_phrases in buildGuideSummaries", () => {
    const summaries = buildGuideSummaries("en");
    const uber = summaries.find((s) => s.guide_id === "uber_book_ride");
    expect(uber).toBeDefined();
    expect(uber?.title).toBe("Book an Uber Ride");
    expect(uber?.start_phrases).toContain("auto book");
  });

  it("multi-word rule blocks 'to book' / 'how to book a table' while matching 1-letter typo 'auto bok pannanum'", () => {
    expect(detectGuide("to book")).toEqual([]);
    expect(detectGuide("how to book a table")).toEqual([]);
    expect(detectGuide("எப்படி food book செய்வது?")).toEqual([]);

    const typoMatches = detectGuide("auto bok pannanum");
    expect(typoMatches[0]?.guide.guide_id).toBe("uber_book_ride");
  });

  it.each([
    { text: "book uber", expected: "uber_book_ride" },
    { text: "auto book pannanum", expected: "uber_book_ride" },
    { text: "cab venum", expected: "uber_book_ride" },
    { text: "ऑटो बुक करना है", expected: "uber_book_ride" },
    { text: "change address in swiggy", expected: "swiggy_change_address" },
    { text: "swiggy address maathanum", expected: "swiggy_change_address" },
    { text: "whatsapp video call pannanum", expected: "whatsapp_video_call" },
    { text: "वीडियो कॉल करना है", expected: "whatsapp_video_call" },
    { text: "Play a song on YouTube", expected: "fam_youtube_song" },
  ])("POSITIVE routing: '$text' -> $expected", async ({ text, expected }) => {
    const res = await handleUtteranceWithAssist(
      createInitialState("en"),
      text,
      0.95,
      null,
      makeFakeInterpretOther()
    );
    expect(res.state.mode).toBe("guiding");
    expect(res.state.guideId).toBe(expected);
  });

  it.each([
    "எப்படி food book செய்வது?",
    "how to book a table",
    "how to book a train ticket",
    "movie ticket kaise book kare",
    "doctor appointment book pannanum",
    "pay electricity bill",
    "order food on swiggy",
    "send money on gpay",
  ])("NEGATIVE routing (must stay idle/unknown): '%s'", async (text) => {
    expect(detectGuide(text)).toEqual([]);
    expect(suggestGuideForQuestion(text, "en")).toBeNull();

    const res = await handleUtteranceWithAssist(
      createInitialState("en"),
      text,
      0.95,
      null,
      makeFakeInterpretOther()
    );
    expect(res.state.mode).toBe("idle");
    expect(res.state.guideId).toBeNull();
    expect(res.reply.kind).toBe("clarify");
  });

  it("rejects mocked LLM start_task uber_book_ride with 0.9 confidence on 'food book' across home mic, home text fallback, and /practice", async () => {
    const uberGuide = getGuideById("uber_book_ride")!;
    expect(isPlausibleGuideStart("எப்படி food book செய்வது?", uberGuide)).toBe(
      false
    );
    expect(isPlausibleGuideStart("food book", uberGuide)).toBe(false);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u === "/api/status") {
          return new Response(
            JSON.stringify({ sarvam: false, llm: true, vision: false }),
            { status: 200 }
          );
        }
        if (u === "/api/interpret") {
          return new Response(
            JSON.stringify({
              intent: "start_task",
              guide_id: "uber_book_ride",
              command: null,
              matched_step_id: null,
              confidence: 0.9,
            }),
            { status: 200 }
          );
        }
        if (u === "/api/elder/me") {
          return new Response(
            JSON.stringify({ error: { code: "unauthorized", message: "No" } }),
            { status: 401 }
          );
        }
        return new Response("{}", { status: 404 });
      })
    );

    // 1. Home mic -> unknown-task reply with guide chips, NEVER starts Uber
    render(React.createElement(HomePage));
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "எப்படி food book செய்வது?",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(
      await screen.findByText(/எனக்கு அந்த வேலை இன்னும் தெரியாது|I don't know that task yet/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Step 1 of 4/)).toBeNull();

    // 2. Home text fallback ("Type what you want to say" after 2 empty retries) -> still guarded to unknown task
    speechMocks.listenOnce.mockResolvedValueOnce({ text: "", confidence: 0 });
    fireEvent.click(await screen.findByRole("button", { name: "Tap to speak" }));
    await screen.findByRole("button", { name: "Tap to speak" });

    speechMocks.listenOnce.mockResolvedValueOnce({ text: "", confidence: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    const textInput = await screen.findByPlaceholderText(
      "Type what you want to say"
    );
    fireEvent.change(textInput, { target: { value: "food book" } });
    fireEvent.click(screen.getByRole("button", { name: "Send typed message" }));

    expect(
      await screen.findByText(/எனக்கு அந்த வேலை இன்னும் தெரியாது|I don't know that task yet/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Step 1 of 4/)).toBeNull();

    cleanup();

    // 3. /practice mic -> same guard rejects LLM wrong start_task and shows unknown-task chips
    render(React.createElement(PracticePage));
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    const sheet = await screen.findByRole("region", {
      name: "Voice helper sheet",
    });
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "food book",
      confidence: 0.95,
    });
    fireEvent.click(
      within(sheet).getByRole("button", { name: "Tap to speak" })
    );

    expect(
      await within(sheet).findByText("I don't know that task yet. I can help with these:")
    ).toBeInTheDocument();
    expect(within(sheet).queryByText(/Step 1 of 4/)).toBeNull();
  });

  it("still accepts 'done', 'repeat', 'back', and 'exit' during an active guide in en, ta, and hi", () => {
    const langs: Array<{
      lang: "en" | "ta" | "hi";
      done: string;
      repeat: string;
      back: string;
      exit: string;
    }> = [
      { lang: "en", done: "done", repeat: "repeat", back: "back", exit: "exit" },
      {
        lang: "ta",
        done: "முடிஞ்சுது",
        repeat: "திரும்ப சொல்லு",
        back: "பின்னாடி போ",
        exit: "வெளியே",
      },
      {
        lang: "hi",
        done: "हो गया",
        repeat: "फिर से बोलो",
        back: "पीछे जाओ",
        exit: "बाहर",
      },
    ];

    for (const row of langs) {
      const started = handleUtterance(
        createInitialState(row.lang),
        "uber",
        0.95
      );
      expect(started.state.guideId).toBe("uber_book_ride");
      expect(started.state.stepIndex).toBe(0);

      const sDone = handleUtterance(started.state, row.done, 0.95);
      expect(sDone.state.stepIndex).toBe(1);

      const sRepeat = handleUtterance(sDone.state, row.repeat, 0.95);
      expect(sRepeat.state.stepIndex).toBe(1);
      expect(sRepeat.reply.kind).toBe("instruction");

      const sBack = handleUtterance(sRepeat.state, row.back, 0.95);
      expect(sBack.state.stepIndex).toBe(0);

      const sExit = handleUtterance(sBack.state, row.exit, 0.95);
      expect(sExit.state.mode).toBe("idle");
      expect(sExit.state.guideId).toBeNull();
    }
  });
});
