/**
 * Tests for Demo mode scenarios (including WhatsApp Tamil and Uber Hindi),
 * Try demo button, 2.5s pacing, "(demo) user said: ..." transcript format,
 * and simulated screen synchronization.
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

  it("defines all 6 scripted demo scenarios in lib/demo.ts", () => {
    expect(DEMO_SCENARIOS).toHaveLength(6);
    expect(DEMO_SCENARIOS.map((s) => s.id)).toEqual([
      "tamil",
      "hindi",
      "mixed_english",
      "scam",
      "whatsapp_ta",
      "uber_hi",
    ]);
  });

  it("plays the Scam scenario with 2.5s pauses, 'Demo' badges, and English subtitles", async () => {
    vi.useFakeTimers();

    render(<HomePage />);

    fireEvent.click(screen.getByRole("button", { name: "Try demo" }));
    expect(
      screen.getByText("Demo mode: sample utterances, no microphone needed.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "4. Scam" }));

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      screen.getByText("Oruthar bank-la irundhu phone panni OTP kekkaranga")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Someone called from the bank and is asking for my OTP")
    ).toBeInTheDocument();
    expect(screen.getByText("Demo")).toBeInTheDocument();
    expect(
      screen.getByRole("alert", { name: "Safety warning card" })
    ).toBeInTheDocument();

    expect(screen.queryByText("help me")).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(screen.getByText("help me")).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Family handoff" })
    ).toBeInTheDocument();
  });

  it("plays WhatsApp (Tamil) and Uber (Hindi) scenarios to their final screens", async () => {
    vi.useFakeTimers();

    render(<HomePage />);
    fireEvent.click(screen.getByRole("button", { name: "Try demo" }));

    // WhatsApp Tamil (5 utterances -> 4 pauses)
    fireEvent.click(screen.getByRole("button", { name: "5. WhatsApp (Tamil)" }));
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      if (i < 4) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2500);
        });
      }
    }
    expect(
      screen.getByRole("heading", { name: "Calling Amma..." })
    ).toBeInTheDocument();
    expect(screen.getByText("Amma-ku video call pannanum")).toBeInTheDocument();

    // Starting Uber Hindi clears Live Conversation from WhatsApp Tamil first
    fireEvent.click(screen.getByRole("button", { name: "6. Uber (Hindi)" }));
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      if (i < 4) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2500);
        });
      }
    }
    expect(
      screen.getByRole("heading", { name: "Ride confirmed" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Amma-ku video call pannanum")).toBeNull();
  });
});
