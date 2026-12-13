/**
 * Integration tests for the BharatByte voice experience on the practice screens (/practice).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);

import PracticePage from "@/app/practice/page";

describe("HomePage voice experience", () => {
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
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("opens BottomSheet from HelperBubble, keeps spoken step on UI tap, and advances on voice 'done'", async () => {
    render(<PracticePage />);

    expect(
      screen.getByRole("heading", { name: "Practice screens" })
    ).toBeInTheDocument();
    expect(screen.getByText("Live Conversation")).toBeInTheDocument();

    // Open BottomSheet by tapping the floating HelperBubble (generic mic state before choosing an app)
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    expect(
      await screen.findByRole("region", { name: "Voice helper sheet" })
    ).toBeInTheDocument();
    expect(screen.getByText("Voice Helper")).toBeInTheDocument();
    expect(screen.queryByText("Step 1 of 4")).not.toBeInTheDocument();

    // Speak "change address" via the 88px mic button
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "change address",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    await waitFor(() => {
      expect(speechMocks.speak).toHaveBeenCalledWith(
        expect.stringContaining("Tap your address name at the very top"),
        "en",
        expect.objectContaining({ onMissingVoice: expect.any(Function) })
      );
    });
    // Wait until the simulated Swiggy screen has rendered the highlighted target.
    // (A plain `?.closest(...)` check silently passes when the element is missing,
    // which made this test flaky on slower CI machines.)
    const locationHeader = await waitFor(() => {
      const el = document.getElementById("location_header");
      expect(el).not.toBeNull();
      expect(el!.closest("[data-highlighted='true']")).not.toBeNull();
      return el!;
    });

    // Tapping inside the simulated app advances the UI screen ONLY;
    // the spoken step remains Step 1 of 4 until the user says "done".
    fireEvent.click(locationHeader);
    expect(
      await screen.findByRole("heading", { name: "Select a location" })
    ).toBeInTheDocument();
    expect(screen.getByText("Step 1 of 4")).toBeInTheDocument();

    // Speak "done" -> spoken step advances to Step 2 of 4
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "done",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    await waitFor(() => {
      expect(screen.getByText("Step 2 of 4")).toBeInTheDocument();
    });
  });

  it("wires Repeat, Pause, and Help buttons cleanly", async () => {
    render(<PracticePage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    await screen.findByRole("region", { name: "Voice helper sheet" });

    // Start guiding
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "change address",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    await waitFor(() => expect(speechMocks.speak).toHaveBeenCalledTimes(1));

    // Repeat button triggers engine "repeat" and speaks again
    fireEvent.click(screen.getByRole("button", { name: "Repeat" }));
    await waitFor(() => expect(speechMocks.speak).toHaveBeenCalledTimes(2));

    // Pause stops speech & listening
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(speechMocks.stopAllSpeech).toHaveBeenCalled();

    // Help triggers FamilyHandoff overlay
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    expect(
      await screen.findByRole("region", { name: "Family handoff" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Send on WhatsApp" })
    ).toHaveAttribute(
      "href",
      expect.stringContaining("https://wa.me/919876543210?text=")
    );
  });

  it("updates step text to the active guide when switching language during WhatsApp and Uber guides", async () => {
    render(<PracticePage />);

    // 1. Start WhatsApp video call guide in English
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    let sheet = await screen.findByRole("region", {
      name: "Voice helper sheet",
    });

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "WhatsApp video call",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    await waitFor(() => {
      expect(
        within(sheet).getByText(
          /Open the chat of the person you want to call/
        )
      ).toBeInTheDocument();
    });

    // Switch language to Tamil during WhatsApp guide -> shows WhatsApp Tamil step (not Swiggy)
    fireEvent.click(screen.getByRole("button", { name: /^Change language/ }));
    fireEvent.click(screen.getByRole("button", { name: "தமிழ்" }));
    expect(
      within(sheet).getByText(
        /நீங்கள் பேச விரும்பும் நபரின் 'Amma' சேட்டைத் தட்டித் திறக்கவும்/
      )
    ).toBeInTheDocument();
    expect(within(sheet).queryByText(/இடத்தின் பெயரைத் தட்டுங்கள்/)).toBeNull();

    // 2. Fresh session for Uber guide in English -> switch to Hindi
    cleanup();
    render(<PracticePage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    sheet = await screen.findByRole("region", {
      name: "Voice helper sheet",
    });

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "book uber",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "பேச தட்டுங்கள்" }));

    await waitFor(() => {
      expect(
        within(sheet).getByText(/திரையில் உள்ள 'Where to\?' என்பதைத் தட்டுங்கள்/)
      ).toBeInTheDocument();
    });

    // Switch language to Hindi during Uber guide -> shows Uber Hindi step (not Swiggy)
    fireEvent.click(
      screen.getByRole("button", {
        name: /^(?:Change language|மொழியை மாற்று|भाषा बदलें)/,
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "हिन्दी" }));
    expect(
      within(sheet).getByText(/स्क्रीन पर 'Where to\?' दबाएँ/)
    ).toBeInTheDocument();
    expect(within(sheet).queryByText(/जगह के नाम पर टैप करें/)).toBeNull();

    // Switch language to English during Uber guide -> shows Uber English step
    fireEvent.click(
      screen.getByRole("button", {
        name: /^(?:Change language|மொழியை மாற்று|भाषा बदलें)/,
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(
      within(sheet).getByText(/Tap 'Where to\?' on the screen/)
    ).toBeInTheDocument();
    expect(within(sheet).queryByText(/Tap your address name/)).toBeNull();

    // Tapping "All apps" returns to the common generic Voice Helper state
    fireEvent.click(screen.getByRole("button", { name: "Back to all apps" }));
    expect(within(sheet).getByText("Voice Helper")).toBeInTheDocument();
    expect(within(sheet).queryByText("Step 1 of 4")).toBeNull();
  });
});
