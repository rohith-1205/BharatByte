/**
 * Site structure tests: "/" is the elder home (big mic, quick buttons, paired badge,
 * no simulated phone), "/practice" holds the simulated phone, no demo text remains
 * anywhere, the speech debug panel only appears with ?debug=1, and page titles.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);

import HomePage, { metadata as homeMetadata } from "@/app/page";
import PracticePage, { metadata as practiceMetadata } from "@/app/practice/page";
import { metadata as familyMetadata } from "@/app/family/layout";

// Words that only belonged to the old scripted demo.
const DEMO_TEXT = /Kamala|Demo mode|Priya \(demo\)|Watch it help/i;

/** Answers /api/elder/me as paired (with a family name) or unpaired. */
function stubFetch(paired: boolean) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: RequestInfo | URL) => {
      if (String(url) === "/api/elder/me") {
        return Promise.resolve(
          paired
            ? new Response(
                JSON.stringify({
                  elderName: "Amma",
                  language: "en",
                  familyName: "Kumar Family",
                }),
                { status: 200 }
              )
            : new Response("{}", { status: 401 })
        );
      }
      if (String(url) === "/api/elder/guides") {
        return Promise.resolve(new Response("[]", { status: 200 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ sarvam: false, llm: false, vision: false }), {
          status: 200,
        })
      );
    })
  );
}

describe("Site structure", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true })
    );
    window.history.pushState({}, "", "/");
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.pushState({}, "", "/");
  });

  it("'/' shows the big mic, quick buttons, top bar and side panel, but no simulated phone", async () => {
    stubFetch(false);
    render(<HomePage />);

    expect(screen.getByRole("button", { name: "Tap to speak" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show my screen" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tell my family" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "What can you help with?" })
    ).toBeInTheDocument();

    // Slim top bar
    expect(screen.getByRole("group", { name: "Choose language" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open settings" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "For families" })).toHaveAttribute(
      "href",
      "/family"
    );

    // Calm side panel (shown on large screens)
    const aside = screen.getByRole("complementary", { name: "About BharatByte" });
    expect(aside).toHaveTextContent("How it works");
    expect(aside).toHaveTextContent("Say what you need.");
    expect(aside).toHaveTextContent("Tamil, Hindi, English and mixed speech.");
    expect(screen.getByRole("link", { name: "1930" })).toHaveAttribute(
      "href",
      "tel:1930"
    );
    expect(
      screen.getByRole("link", { name: "Try the practice screens" })
    ).toHaveAttribute("href", "/practice");

    // Footer
    expect(screen.getByText("Team BharatByte")).toBeInTheDocument();

    // Not paired: no badge. Never the simulated phone or helper bubble.
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/elder/me", expect.anything()));
    expect(screen.queryByText(/Connected to/)).toBeNull();
    expect(screen.queryByLabelText("Simulated phone screen")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Open BharatByte voice helper" })
    ).toBeNull();
    expect(document.body.textContent).not.toMatch(DEMO_TEXT);
  });

  it("'/' shows the Connected badge when paired", async () => {
    stubFetch(true);
    render(<HomePage />);

    expect(await screen.findByText("Connected to Kumar Family")).toBeInTheDocument();
  });

  it("'/practice' shows the Practice screens heading, the simulated phone and a link home", () => {
    stubFetch(false);
    render(<PracticePage />);

    expect(
      screen.getByRole("heading", { name: "Practice screens" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Simulated app screens for trying BharatByte safely. No real accounts are used."
      )
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Simulated phone screen")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/"
    );
  });

  it("no element on either page, Settings or the family hand-off mentions the old demo", async () => {
    stubFetch(false);
    const home = render(<HomePage />);
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    expect(screen.getByRole("dialog", { name: "BharatByte Settings" })).toBeInTheDocument();
    expect(screen.getByText("Voice: browser")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(DEMO_TEXT);
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));

    // Family hand-off without a saved contact
    fireEvent.click(screen.getByRole("button", { name: "Tell my family" }));
    expect(
      await screen.findByRole("region", { name: "Family handoff" })
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(DEMO_TEXT);
    home.unmount();

    render(<PracticePage />);
    expect(document.body.textContent).not.toMatch(DEMO_TEXT);
  });

  it("shows the speech debug panel only with ?debug=1", async () => {
    stubFetch(false);
    const first = render(<HomePage />);
    expect(screen.queryByRole("region", { name: "Speech debug panel" })).toBeNull();
    first.unmount();

    window.history.pushState({}, "", "/?debug=1");
    const second = render(<HomePage />);
    expect(
      await screen.findByRole("region", { name: "Speech debug panel" })
    ).toBeInTheDocument();
    second.unmount();

    window.history.pushState({}, "", "/practice?debug=1");
    render(<PracticePage />);
    expect(
      await screen.findByRole("region", { name: "Speech debug panel" })
    ).toBeInTheDocument();
  });

  it("sets the page titles", () => {
    expect(homeMetadata.title).toBe("BharatByte");
    expect(practiceMetadata.title).toBe("Practice screens - BharatByte");
    expect(familyMetadata.title).toBe("BharatByte Family");
  });
});
