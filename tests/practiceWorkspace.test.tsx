/**
 * Tests for the practice screens workspace (/practice): phone context pill and
 * helper tooltip, Settings larger text, chat thread with the Under-the-hood trace,
 * the "AI assist" badge, deferred onboarding and a single SuccessCard on completion.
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

import PracticePage from "@/app/practice/page";

describe("Practice screens workspace", () => {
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

  it("renders the heading, phone context pill, helper tooltip, and saves larger text", async () => {
    render(<PracticePage />);

    expect(
      screen.getByRole("heading", { name: "Practice screens" })
    ).toBeInTheDocument();

    // Phone context pill & pulsing tooltip
    expect(screen.getByText("Ready to help")).toBeInTheDocument();
    expect(screen.getByText("Stuck? Tap and speak.")).toBeInTheDocument();
    expect(screen.queryByText("Demo Phone")).not.toBeInTheDocument();

    // Larger text accessibility toggle autosaves even when closing without Save Settings
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    fireEvent.click(screen.getByLabelText("Larger text"));
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    expect(document.documentElement.getAttribute("data-larger-text")).toBe(
      "true"
    );
  });

  it("marks the reply 'AI assist' only after /api/interpret succeeds", async () => {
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

    render(<PracticePage />);
    const transcript = screen.getByRole("region", {
      name: "Conversation transcript",
    });
    expect(within(transcript).queryByText("AI assist")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "Arrange a ride to reach Apollo hospital",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    expect(await within(transcript).findByText("AI assist")).toBeInTheDocument();
  });

  it("starts a guide from an example phrase and shows the Under the hood pipeline trace", async () => {
    render(<PracticePage />);

    // Click empty-state example chip -> enters guiding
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

    // A scam phrase shows the safety warning card
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "Caller is asking for my OTP 482910",
      confidence: 0.95,
    });
    fireEvent.click(await screen.findByRole("button", { name: "பேச தட்டுங்கள்" }));
    const safetyCard = await screen.findByRole("region", {
      name: "Safety warning card",
    });
    expect(within(safetyCard).getByRole("alert")).toBeInTheDocument();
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
        pilotMode: false,
        largerText: false,
      })
    );

    render(<PracticePage />);

    // First load shows the practice screens immediately, NOT onboarding dialog
    expect(
      screen.getByRole("heading", { name: "Practice screens" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Welcome to BharatByte setup" })
    ).toBeNull();

    // Tapping the helper bubble opens onboarding for a first-time user
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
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
        "Tap the mic and tell me what you need help with."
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
      fireEvent.click(screen.getByRole("button", { name: "बोलने के लिए टैप करें" }));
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
