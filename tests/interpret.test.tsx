/**
 * Tests for optional LLM interpretation (/api/interpret, handleUtteranceWithAssist,
 * and TranscriptPanel "AI assist" transparency tag).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { POST as postInterpret } from "@/app/api/interpret/route";
import { TranscriptPanel } from "@/components/TranscriptPanel";
import {
  buildGuideSummaries,
  createInitialState,
  handleUtteranceWithAssist,
} from "@/lib/engine";

function makeInterpretReq(text: string, activeGuideId: string | null = null) {
  return new Request("http://localhost/api/interpret", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      lang: "en",
      activeGuideId,
      currentStepId: null,
      guides: buildGuideSummaries("en"),
    }),
  });
}

describe("Optional LLM interpretation", () => {
  const origProvider = process.env.LLM_PROVIDER;
  const origKey = process.env.LLM_API_KEY;

  beforeEach(() => {
    delete process.env.LLM_PROVIDER;
    delete process.env.LLM_API_KEY;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (origProvider !== undefined) process.env.LLM_PROVIDER = origProvider;
    else delete process.env.LLM_PROVIDER;
    if (origKey !== undefined) process.env.LLM_API_KEY = origKey;
    else delete process.env.LLM_API_KEY;
  });

  it("returns 501 { error: 'key not set' } when LLM_API_KEY is missing and engine uses rules only", async () => {
    const res = await postInterpret(makeInterpretReq("I need food delivered"));
    expect(res.status).toBe(501);
    expect(await res.json()).toEqual({ error: "key not set" });

    const ruleOnly = await handleUtteranceWithAssist(
      createInitialState("en"),
      "Play a song",
      0.95,
      null
    );
    expect(ruleOnly.usedAiAssist).toBe(false);
    expect(ruleOnly.reply.kind).toBe("clarify");
  });

  it("accepts valid structured JSON from mocked Gemini & Anthropic and rejects invalid JSON or unknown step", async () => {
    process.env.LLM_PROVIDER = "gemini";
    process.env.LLM_API_KEY = "test-llm-key";

    // Valid Gemini response
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        intent: "start_task",
                        guide_id: "uber_book_ride",
                        command: null,
                        matched_step_id: null,
                        confidence: 0.88,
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

    const validRes = await postInterpret(
      makeInterpretReq("I need to go to hospital")
    );
    expect(validRes.status).toBe(200);
    expect(await validRes.json()).toEqual({
      intent: "start_task",
      guide_id: "uber_book_ride",
      command: null,
      matched_step_id: null,
      confidence: 0.88,
    });

    // Invalid JSON from Anthropic -> 502
    process.env.LLM_PROVIDER = "anthropic";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({ content: [{ text: "{not-valid-json" }] }),
          { status: 200 }
        )
      )
    );
    const badJsonRes = await postInterpret(makeInterpretReq("Need help"));
    expect(badJsonRes.status).toBe(502);

    // Unknown step_id -> 502
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [
              {
                text: JSON.stringify({
                  intent: "describe_screen",
                  guide_id: "swiggy_change_address",
                  command: null,
                  matched_step_id: "step_999_fake",
                  confidence: 0.9,
                }),
              },
            ],
          }),
          { status: 200 }
        )
      )
    );
    const unknownStepRes = await postInterpret(
      makeInterpretReq("I see a button", "swiggy_change_address")
    );
    expect(unknownStepRes.status).toBe(502);

    // Text > 500 chars -> 413
    const longRes = await postInterpret(makeInterpretReq("x".repeat(501)));
    expect(longRes.status).toBe(413);
  });

  it("uses valid LLM result (>=0.75 + anchor), rejects unanchored/low-confidence start_task, and runs safety before LLM", async () => {
    // 1. Valid anchored start_task (>= 0.75 + 'ride' anchor without exact rule phrase) -> usedAiAssist: true
    const validRes = await handleUtteranceWithAssist(
      createInitialState("en"),
      "Arrange a ride to reach Apollo hospital",
      0.95,
      null,
      async () => ({
        intent: "start_task",
        guide_id: "uber_book_ride",
        command: null,
        matched_step_id: null,
        confidence: 0.85,
      })
    );
    expect(validRes.usedAiAssist).toBe(true);
    expect(validRes.state.guideId).toBe("uber_book_ride");
    expect(validRes.screen).toBe("uber_home");

    // 1b. Unanchored LLM start_task is rejected even with high confidence
    const unanchored = await handleUtteranceWithAssist(
      createInitialState("en"),
      "I need to reach Apollo hospital",
      0.95,
      null,
      async () => ({
        intent: "start_task",
        guide_id: "uber_book_ride",
        command: null,
        matched_step_id: null,
        confidence: 0.9,
      })
    );
    expect(unanchored.usedAiAssist).toBe(false);
    expect(unanchored.state.mode).toBe("idle");
    expect(unanchored.state.guideId).toBeNull();

    // 2. Low confidence (< 0.6) ignored -> keeps rule-based clarify reply
    const lowConfRes = await handleUtteranceWithAssist(
      createInitialState("en"),
      "Something unclear",
      0.95,
      null,
      async () => ({
        intent: "start_task",
        guide_id: "uber_book_ride",
        command: null,
        matched_step_id: null,
        confidence: 0.45,
      })
    );
    expect(lowConfRes.usedAiAssist).toBe(false);
    expect(lowConfRes.state.mode).toBe("idle");
    expect(lowConfRes.reply.kind).toBe("clarify");

    // 3. Unknown step ignored -> keeps rule-based clarify reply
    const unknownStep = await handleUtteranceWithAssist(
      { ...createInitialState("en"), mode: "guiding", guideId: "swiggy_change_address" },
      "I see something weird",
      0.95,
      null,
      async () => ({
        intent: "describe_screen",
        guide_id: "swiggy_change_address",
        command: null,
        matched_step_id: "nonexistent_step",
        confidence: 0.92,
      })
    );
    expect(unknownStep.usedAiAssist).toBe(false);
    expect(unknownStep.reply.kind).toBe("clarify");

    // 4. Invalid schema ignored
    const invalidSchema = await handleUtteranceWithAssist(
      createInitialState("en"),
      "Something",
      0.95,
      null,
      async () => ({ bad: "object" })
    );
    expect(invalidSchema.usedAiAssist).toBe(false);
    expect(invalidSchema.reply.kind).toBe("clarify");

    // 5. Safety triggers BEFORE any LLM call (interpretFn never called!)
    const interpretSpy = vi.fn();
    const safetyRes = await handleUtteranceWithAssist(
      createInitialState("en"),
      "Someone is asking for my OTP 482910",
      0.95,
      null,
      interpretSpy
    );
    expect(interpretSpy).not.toHaveBeenCalled();
    expect(safetyRes.state.mode).toBe("safety");
    expect(safetyRes.reply.kind).toBe("safety");
    expect(safetyRes.reply.text).not.toContain("482910");
  });

  it("renders 'AI assist' tag in TranscriptPanel when usedAiAssist is true", () => {
    render(
      <TranscriptPanel
        entries={[
          {
            id: "1",
            speaker: "assistant",
            text: "Tap 'Where to?' on the screen.",
            lang: "en",
            usedAiAssist: true,
          },
          {
            id: "2",
            speaker: "assistant",
            text: "Tap Add address.",
            lang: "en",
            usedAiAssist: false,
          },
        ]}
      />
    );

    const tags = screen.getAllByText("AI assist");
    expect(tags).toHaveLength(1);
  });
});
