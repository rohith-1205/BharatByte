/**
 * Tests for the redesigned BharatByte judge-ready landing and interactive workspace:
 * Hero, Problem strip, Live FeatureChips, realistic Phone/Bubble/Context pill,
 * Demo persona story cards, Chat thread + Under-the-hood trace, Mode badge,
 * How It Works, and Footer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);

import HomePage from "@/app/page";

describe("BharatByte redesigned workspace", () => {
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
        pilotMode: false,
      })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ sarvam: true, llm: true, vision: true }),
          { status: 200 }
        )
      )
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("renders hero, problem strip, mode badge, realistic phone tooltip, how it works, and footer", async () => {
    render(<HomePage />);

    // 1. Hero
    expect(
      screen.getByText(
        "When an app confuses your parents, BharatByte talks them through it."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Watch it help Kamala" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try it with your voice" })
    ).toBeInTheDocument();
    expect(screen.getByText("Works without any API key")).toBeInTheDocument();

    // 2. Problem strip
    expect(screen.getByText("Stuck on a new screen")).toBeInTheDocument();
    expect(screen.getByText("Waiting for a callback")).toBeInTheDocument();
    expect(screen.getByText("Scams strike in that moment")).toBeInTheDocument();

    // 3. Mode badge from /api/status + click explanation (shows "AI key set" before /api/interpret succeeds)
    await waitFor(() => {
      expect(screen.getByText("Sarvam voice connected")).toBeInTheDocument();
      expect(screen.getByText("AI key set")).toBeInTheDocument();
    });
    expect(screen.queryByText("AI assist on")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Voice and AI mode status" })
    );
    expect(screen.getByText(/Keyless mode:/i)).toBeInTheDocument();

    // 4. Phone context pill & pulsing tooltip
    expect(screen.getByText("Ready to help")).toBeInTheDocument();
    expect(screen.getByText("Stuck? Tap and speak.")).toBeInTheDocument();
    expect(screen.queryByText("Demo Phone")).not.toBeInTheDocument();

    // 5. How it works & Footer
    expect(screen.getByText("How it works")).toBeInTheDocument();
    expect(
      screen.getByText(
        "OTPs and PINs are removed before anything is processed. No audio is stored."
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/Built by voice with Wispr Flow/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Cyber-fraud helpline: 1930/i })
    ).toHaveAttribute("href", "tel:1930");

    // 6. Larger text accessibility toggle autosaves even when closing without Save Settings
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    fireEvent.click(screen.getByLabelText("Larger text"));
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    expect(document.documentElement.getAttribute("data-larger-text")).toBe(
      "true"
    );
  });

  it("upgrades mode badge from 'AI key set' to 'AI assist on' only after /api/interpret succeeds", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/status")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ sarvam: false, llm: true, vision: false }),
              { status: 200 }
            )
          );
        }
        if (url.includes("/api/interpret")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                intent: "start_task",
                guide_id: "uber_book_ride",
                command: null,
                matched_step_id: null,
                confidence: 0.9,
              }),
              { status: 200 }
            )
          );
        }
        return Promise.resolve(new Response("{}", { status: 404 }));
      })
    );

    render(<HomePage />);
    expect(await screen.findByText("AI key set")).toBeInTheDocument();
    expect(screen.queryByText("AI assist on")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "I need to reach Apollo hospital",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    expect(await screen.findByText("AI assist on")).toBeInTheDocument();
  });

  it("illuminates feature chips live and shows the Under the hood pipeline trace", async () => {
    render(<HomePage />);

    const featuresRegion = screen.getByRole("region", {
      name: "BharatByte live features",
    });

    // Click empty-state example chip -> enters guiding -> "Talk me through it" glows
    fireEvent.click(
      screen.getByRole("button", {
        name: "Try phrase: Swiggy address maathanum",
      })
    );

    await waitFor(() => {
      expect(
        screen.getByText("Swiggy · Change address · Step 1 of 4")
      ).toBeInTheDocument();
    });

    const talkCard = within(featuresRegion)
      .getByText("Talk me through it")
      .closest("[data-feature-active]");
    expect(talkCard).toHaveAttribute("data-feature-active", "true");

    // Toggle "Under the hood" -> shows redacted trace & source
    fireEvent.click(
      screen.getByRole("button", { name: "Toggle under the hood trace" })
    );
    expect(
      screen.getByLabelText("Turn decision pipeline")
    ).toHaveTextContent(/Heard \(redacted\): Swiggy address maathanum/);
    expect(
      screen.getByLabelText("Turn decision pipeline")
    ).toHaveTextContent(/Safety check: passed/);
    expect(
      screen.getByLabelText("Turn decision pipeline")
    ).toHaveTextContent(/Source: rules/);

    // Trigger "stuck" -> "Tell me what you see" glows
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "I'm stuck",
      confidence: 0.95,
    });
    fireEvent.click(await screen.findByRole("button", { name: "Tap to speak" }));

    await waitFor(() => {
      const seeCard = within(featuresRegion)
        .getByText("Tell me what you see")
        .closest("[data-feature-active]");
      expect(seeCard).toHaveAttribute("data-feature-active", "true");
    });

    // Trigger safety -> "Keep me safe" glows
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "Caller is asking for my OTP 482910",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    await waitFor(() => {
      const safeCard = within(featuresRegion)
        .getByText("Keep me safe")
        .closest("[data-feature-active]");
      expect(safeCard).toHaveAttribute("data-feature-active", "true");
    });

    // Trigger Help -> "Call my family" glows
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    await waitFor(() => {
      const familyCard = within(featuresRegion)
        .getByText("Call my family")
        .closest("[data-feature-active]");
      expect(familyCard).toHaveAttribute("data-feature-active", "true");
    });
  });

  it("defers Onboarding until voice is tapped and shows a single SuccessCard without stacked BottomSheet on completion", async () => {
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({
        onboarded: false,
        lang: "en",
        contactName: "",
        contactPhone: "",
        contactConsent: false,
        demoMode: false,
        pilotMode: false,
        largerText: false,
      })
    );

    render(<HomePage />);

    // First load shows Hero immediately, NOT onboarding dialog
    expect(
      screen.getByText(
        "When an app confuses your parents, BharatByte talks them through it."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Welcome to BharatByte setup" })
    ).toBeNull();

    // Tapping "Try it with your voice" opens onboarding for first-time user
    fireEvent.click(screen.getByRole("button", { name: "Try it with your voice" }));
    expect(
      screen.getByRole("dialog", { name: "Welcome to BharatByte setup" })
    ).toBeInTheDocument();

    // Choose Hindi in onboarding -> opens Voice helper sheet with Hindi + English subtitle
    fireEvent.click(screen.getByRole("button", { name: "हिंदी" }));
    fireEvent.click(screen.getByRole("button", { name: "Start BharatByte" }));

    const sheet = await screen.findByRole("region", {
      name: "Voice helper sheet",
    });
    expect(
      within(sheet).getByText(
        "Tap the mic and ask about Swiggy address, WhatsApp video call, or Uber."
      )
    ).toBeInTheDocument();

    // Complete 4-step guide -> only SuccessCard shows (BottomSheet hidden on done)
    speechMocks.listenOnce
      .mockResolvedValueOnce({ text: "change address", confidence: 0.95 })
      .mockResolvedValueOnce({ text: "done", confidence: 0.95 })
      .mockResolvedValueOnce({ text: "done", confidence: 0.95 })
      .mockResolvedValueOnce({ text: "done", confidence: 0.95 })
      .mockResolvedValueOnce({ text: "done", confidence: 0.95 });

    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
      await waitFor(() =>
        expect(speechMocks.speak).toHaveBeenCalledTimes(i + 1)
      );
    }

    expect(
      screen.getByRole("region", { name: "Success card" })
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole("region", { name: "Voice helper sheet" })
      ).toBeNull();
    });
  });
});
