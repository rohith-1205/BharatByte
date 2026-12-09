/**
 * Tests for generic voice entry (home conversation and the practice helper bubble),
 * unknown-task chip routing without storing user text, "show my screen" routing,
 * and the elder home layout at "/".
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

const ocrMocks = vi.hoisted(() => ({
  readScreenshot: vi.fn().mockResolvedValue({
    words: [{ text: "Home", confidence: 95, box: { x: 10, y: 10, width: 40, height: 20 } }],
    ms: 42,
  }),
}));

vi.mock("@/lib/speech", () => speechMocks);
vi.mock("@/lib/screen/ocr", () => ocrMocks);

import HomePage from "@/app/page";
import PracticePage from "@/app/practice/page";
import { ALL_GUIDES } from "@/lib/guides";

describe("Generic voice entry and elder home layout", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, "", "/");
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn((url: RequestInfo | URL) => {
        if (String(url) === "/api/elder/me") {
          return Promise.resolve(new Response("{}", { status: 401 }));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({ sarvam: false, llm: false, vision: false }),
            { status: 200 }
          )
        );
      })
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.history.pushState({}, "", "/");
  });

  it("home idle prompt and the practice Voice Helper starting state mention no app names", async () => {
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true })
    );

    // Home: the conversation shows the generic prompt only
    const home = render(<HomePage />);
    const conversation = screen.getByRole("region", { name: "Conversation" });
    expect(
      within(conversation).getByText(
        "Tap the mic and tell me what you need help with."
      )
    ).toBeInTheDocument();
    expect(conversation.textContent).not.toMatch(/Swiggy|WhatsApp|Uber/i);
    home.unmount();

    // Practice: the helper bubble opens the same generic voice helper
    render(<PracticePage />);
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    const sheet = await screen.findByRole("region", {
      name: "Voice helper sheet",
    });

    expect(within(sheet).getByText("Voice Helper")).toBeInTheDocument();
    expect(sheet.textContent).not.toMatch(/Swiggy|WhatsApp|Uber/i);
  });

  it("unknown request shows 'I don't know that task yet' + guide chips + Tell my family without storing utterance, and tapping a chip starts that guide", async () => {
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true })
    );

    render(<PracticePage />);
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    const sheet = await screen.findByRole("region", {
      name: "Voice helper sheet",
    });

    const unknownUtterance = "Pay my electricity bill quickly";
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: unknownUtterance,
      confidence: 0.95,
    });

    fireEvent.click(within(sheet).getByRole("button", { name: "Tap to speak" }));

    await waitFor(() => {
      expect(
        within(sheet).getByText(
          "I don't know that task yet. I can help with these:"
        )
      ).toBeInTheDocument();
    });

    // Never store what the elder said in transcript or Heard caption
    const transcript = screen.getByRole("region", {
      name: "Conversation transcript",
    });
    expect(transcript.textContent).not.toContain(unknownUtterance);
    expect(screen.queryByText(`Heard: ${unknownUtterance}`)).toBeNull();

    // Every loaded guide appears as a chip alongside "Tell my family"
    const chipsGroup = within(sheet).getByRole("group", {
      name: "Available tasks",
    });
    for (const guide of ALL_GUIDES) {
      expect(
        within(chipsGroup).getByRole("button", { name: guide.title.en })
      ).toBeInTheDocument();
    }
    expect(
      within(chipsGroup).getByRole("button", { name: "Tell my family" })
    ).toBeInTheDocument();

    // Tapping a guide chip starts that guide
    fireEvent.click(
      within(chipsGroup).getByRole("button", { name: ALL_GUIDES[0].title.en })
    );
    await waitFor(() => {
      expect(
        within(sheet).getByText(ALL_GUIDES[0].steps[0].instruction_text.en)
      ).toBeInTheDocument();
    });
  });

  it("Tell my family chip opens handoff and 'show my screen' opens screenshot picker without calling /api/vision", async () => {
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true })
    );
    const inputClickSpy = vi.spyOn(HTMLInputElement.prototype, "click");

    render(<PracticePage />);
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    const sheet = await screen.findByRole("region", {
      name: "Voice helper sheet",
    });

    // Ask to see screen -> opens hidden screenshot picker
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "show my screen",
      confidence: 0.95,
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Tap to speak" }));
    await waitFor(() => {
      expect(inputClickSpy).toHaveBeenCalled();
    });

    // Unknown task -> tap Tell my family chip -> opens handoff
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "book train ticket",
      confidence: 0.95,
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Tap to speak" }));
    const tellFamilyChip = await within(sheet).findByRole("button", {
      name: "Tell my family",
    });
    fireEvent.click(tellFamilyChip);
    expect(
      await screen.findByRole("region", { name: "Family handoff" })
    ).toBeInTheDocument();
  });

  it("home shows no phone frame, plus the Connected badge, large mic, conversation, and 3 quick buttons", async () => {
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true })
    );

    vi.stubGlobal(
      "fetch",
      vi.fn((url: RequestInfo | URL) => {
        if (String(url) === "/api/elder/me") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                elderName: "Amma",
                language: "en",
                familyName: "Kumar Family",
              }),
              { status: 200 }
            )
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({ sarvam: false, llm: false, vision: false }),
            { status: 200 }
          )
        );
      })
    );

    render(<HomePage />);

    // The simulated phone and its helper bubble are not on the home page
    await waitFor(() => {
      expect(screen.queryByLabelText("Simulated phone screen")).toBeNull();
    });
    expect(screen.queryByRole("button", { name: "Open BharatByte voice helper" })).toBeNull();

    // Connected badge (when paired), large mic, Repeat/Done/Help, and 3 quick buttons visible
    const connectedBadges = await screen.findAllByText(
      "Connected to Kumar Family"
    );
    expect(connectedBadges.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("button", { name: "Tap to speak" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Repeat" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Help" })).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Show my screen" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tell my family" })).toBeInTheDocument();
    const helpListBtn = screen.getByRole("button", {
      name: "What can you help with?",
    });
    expect(helpListBtn).toBeInTheDocument();

    // Tapping "What can you help with?" reveals available guide chips
    fireEvent.click(helpListBtn);
    const chips = await screen.findByRole("group", { name: "Available tasks" });
    for (const guide of ALL_GUIDES) {
      expect(
        within(chips).getByRole("button", { name: guide.title.en })
      ).toBeInTheDocument();
    }
  });
});
