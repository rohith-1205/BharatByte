/**
 * Tests for Demo mode scenarios, Try demo button, 2.5s pacing,
 * "(demo) user said: ..." transcript format, and simulated screen synchronization.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);

import { DEMO_SCENARIOS } from "@/lib/demo";
import HomePage from "@/app/page";

describe("Demo mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({
        onboarded: true,
        lang: "en",
        contactName: "Priya",
        contactPhone: "919876543210",
        contactConsent: true,
        demoMode: false,
      })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );
    speechMocks.speak.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("defines all 4 scripted demo scenarios in lib/demo.ts", () => {
    expect(DEMO_SCENARIOS).toHaveLength(4);
    expect(DEMO_SCENARIOS.map((s) => s.id)).toEqual([
      "tamil",
      "hindi",
      "mixed_english",
      "scam",
    ]);
  });

  it("plays a scripted scenario with 2.5s pauses, '(demo) user said:' logs, and screen updates", async () => {
    vi.useFakeTimers();

    render(<HomePage />);

    // Visible "Try demo" button on first load
    fireEvent.click(screen.getByRole("button", { name: "Try demo" }));
    expect(
      screen.getByText("Demo mode: sample utterances, no microphone needed.")
    ).toBeInTheDocument();

    // Start Scenario 4 (Scam): 2 utterances separated by 2500ms
    fireEvent.click(screen.getByRole("button", { name: "4. Scam" }));

    // Flush first utterance + async speak
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      screen.getByText(
        "(demo) user said: Oruthar bank-la irundhu phone panni OTP kekkaranga"
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("alert", { name: "Safety warning card" })
    ).toBeInTheDocument();

    // Before 2.5s elapses, second utterance hasn't run yet
    expect(
      screen.queryByText("(demo) user said: help me")
    ).not.toBeInTheDocument();

    // Advance 2500ms -> second utterance runs and triggers FamilyHandoff
    await act(async () => {
      vi.advanceTimersByTime(2500);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("(demo) user said: help me")).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Family handoff" })
    ).toBeInTheDocument();
  });

  it("completes the Mixed English demo scenario through stuck recovery to Saved screen", async () => {
    vi.useFakeTimers();

    render(<HomePage />);
    fireEvent.click(screen.getByRole("button", { name: "Try demo" }));
    fireEvent.click(screen.getByRole("button", { name: "3. Mixed English" }));

    // 7 utterances -> 6 pauses of 2500ms each
    for (let i = 0; i < 7; i += 1) {
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      if (i < 6) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2500);
        });
      }
    }

    // Flush Framer Motion AnimatePresence mode="wait" transition for Saved screen
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(
      screen.getByRole("heading", { name: "Well done! You did it yourself." })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Address saved" })
    ).toBeInTheDocument();
  });
});
