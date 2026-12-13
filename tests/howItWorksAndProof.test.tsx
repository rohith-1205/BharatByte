/**
 * Tests for /how-it-works, live status & device offline check, public/build-stats.json,
 * Proof mode (default off, Settings toggle, "guard-rejected" on "food book", ScreenHelp
 * sent line count & raw request body with zero image key), and universal privacy receipts.
 */
import React from "react";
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
import HowItWorksPage from "@/app/how-it-works/page";
import { AskFamilyToTeach } from "@/components/AskFamilyToTeach";
import { HowItWorksContent } from "@/components/HowItWorksContent";
import { ScreenHelp } from "@/components/ScreenHelp";
import { Settings } from "@/components/Settings";
import type { BuildStats } from "@/lib/buildStats";
import { formatScreenAskPrivacyReceipt, MESSAGES } from "@/lib/messages";
import { checkOfflineGuidesReady } from "@/lib/offlineStatus";
import { DEFAULT_PREFS, loadPrefs } from "@/lib/prefs";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockCacheStorage(entries: Record<string, string[]>) {
  const originalCaches = globalThis.caches;
  const fakeCaches = {
    keys: vi.fn(async () => Object.keys(entries)),
    open: vi.fn(async (name: string) => ({
      keys: vi.fn(async () =>
        (entries[name] ?? []).map((u) => new Request(`http://localhost:3000${u}`))
      ),
    })),
  } as unknown as CacheStorage;
  Object.defineProperty(globalThis, "caches", {
    configurable: true,
    value: fakeCaches,
  });
  return () => {
    Object.defineProperty(globalThis, "caches", {
      configurable: true,
      value: originalCaches,
    });
  };
}

function mockServiceWorkerController(active: boolean) {
  const originalSw = navigator.serviceWorker;
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { controller: active ? {} : null },
  });
  return () => {
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: originalSw,
    });
  };
}

const sampleStats: BuildStats = {
  checkedAt: "2026-12-12",
  eval: {
    commands: { hits: 78, total: 78 },
    guides: { hits: 30, total: 30 },
    safetyRecall: { hits: 24, total: 24 },
    falseAlarms: { hits: 0, total: 24 },
  },
  tests: {
    passed: 412,
    total: 413,
  },
};

describe("/how-it-works page, status panel, offline check, and build-stats.json", () => {
  let restoreCaches: (() => void) | null = null;
  let restoreSw: (() => void) | null = null;

  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    restoreCaches?.();
    restoreCaches = null;
    restoreSw?.();
    restoreSw = null;
    vi.unstubAllGlobals();
  });

  it("checks offline guides strictly on-device via Service Worker + Cache Storage", async () => {
    restoreSw = mockServiceWorkerController(false);
    restoreCaches = mockCacheStorage({
      pages: ["/", "/_next/static/chunks/main.js"],
    });
    expect(await checkOfflineGuidesReady()).toBe(false);

    restoreSw();
    restoreSw = mockServiceWorkerController(true);
    restoreCaches();
    restoreCaches = mockCacheStorage({ pages: ["/"] });
    // Missing JS/guide bundle -> still false
    expect(await checkOfflineGuidesReady()).toBe(false);

    restoreCaches();
    restoreCaches = mockCacheStorage({
      pages: ["/", "/_next/static/chunks/app.js"],
    });
    expect(await checkOfflineGuidesReady()).toBe(true);
  });

  it("renders live status (all ok + offline ready), exact safety line, and dynamic build-stats denominators", async () => {
    restoreSw = mockServiceWorkerController(true);
    restoreCaches = mockCacheStorage({
      "bharatbyte-precache": ["/", "/_next/static/chunks/guides.js"],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) => {
        if (String(url) === "/api/status") {
          return jsonResponse({
            sarvam: true,
            llm: true,
            vision: true,
            db: "ok",
            dbLatencyMs: 14,
          });
        }
        return jsonResponse({}, 404);
      })
    );

    render(<HowItWorksContent initialStats={sampleStats} />);

    await waitFor(() => {
      expect(screen.getByTestId("status-voice")).toHaveTextContent("Sarvam ok");
      expect(screen.getByTestId("status-ai")).toHaveTextContent("on");
      expect(screen.getByTestId("status-db")).toHaveTextContent("ok (14 ms)");
      expect(screen.getByTestId("status-offline")).toHaveTextContent("ready");
    });

    expect(
      screen.getByText(
        "Scam checks run on what you say before routing. Screen-help answers and AI-drafted guides pass deterministic safety validation. The AI interpreter can only return labels from a fixed list."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(MESSAGES.statusNeedsInternetSummary.en)
    ).toBeInTheDocument();
    expect(
      screen.getByText(MESSAGES.screenOcrEnglishOnlyNotice.en)
    ).toBeInTheDocument();

    expect(screen.getByText("78/78")).toBeInTheDocument();
    expect(screen.getByText("30/30")).toBeInTheDocument();
    expect(screen.getByText("24/24")).toBeInTheDocument();
    expect(screen.getByText("0/24")).toBeInTheDocument();
    expect(screen.getByText("412/413")).toBeInTheDocument();
    expect(screen.getByText("from the check run on 2026-12-12")).toBeInTheDocument();
  });

  it("renders degraded live states when Sarvam is down, AI is off, DB is unconfigured, and offline cache is missing", async () => {
    restoreSw = mockServiceWorkerController(false);
    restoreCaches = mockCacheStorage({});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) => {
        if (String(url) === "/api/status") {
          return jsonResponse({
            sarvam: false,
            llm: false,
            vision: false,
            db: "not_configured",
            dbLatencyMs: null,
          });
        }
        return jsonResponse({}, 404);
      })
    );

    render(<HowItWorksContent initialStats={sampleStats} />);

    await waitFor(() => {
      expect(screen.getByTestId("status-voice")).toHaveTextContent("basic voice");
      expect(screen.getByTestId("status-ai")).toHaveTextContent("off");
      expect(screen.getByTestId("status-db")).toHaveTextContent("off (no key)");
      expect(screen.getByTestId("status-offline")).toHaveTextContent(
        "not cached yet — open once online"
      );
    });
  });

  it("Server page app/how-it-works reads public/build-stats.json directly", async () => {
    restoreSw = mockServiceWorkerController(false);
    restoreCaches = mockCacheStorage({});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          sarvam: false,
          llm: false,
          vision: false,
          db: "not_configured",
          dbLatencyMs: null,
        })
      )
    );

    render(HowItWorksPage());
    expect(await screen.findByText(/78\/78/)).toBeInTheDocument();
    expect(screen.getByText(/from the check run on /)).toBeInTheDocument();
  });
});

describe("Links, Settings Proof mode toggle, guard-rejected Proof chip, and privacy receipts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("links /how-it-works from Home footer and Settings, and Proof mode defaults off and saves cleanly", async () => {
    expect(loadPrefs().proofMode).toBe(false);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          sarvam: false,
          llm: false,
          vision: false,
          db: "not_configured",
          dbLatencyMs: null,
        })
      )
    );
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ onboarded: true, lang: "en" })
    );

    const homeView = render(<HomePage />);
    const footerLink = screen.getByRole("link", { name: MESSAGES.howItWorksBtn.en });
    expect(footerLink).toHaveAttribute("href", "/how-it-works");
    homeView.unmount();

    const onSave = vi.fn();
    render(
      <Settings
        isOpen={true}
        prefs={DEFAULT_PREFS}
        sarvamConnected={false}
        onSave={onSave}
        onClose={vi.fn()}
      />
    );

    expect(
      screen.getByRole("link", { name: MESSAGES.howItWorksBtn.en })
    ).toHaveAttribute("href", "/how-it-works");

    const toggle = screen.getByRole("checkbox", { name: "Proof mode" });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(loadPrefs().proofMode).toBe(true);
  });

  it("Proof mode shows 'guard-rejected' for 'food book' when mocked AI returns a wrong guide", async () => {
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ onboarded: true, lang: "en", proofMode: true })
    );

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) => {
        const u = String(url);
        if (u === "/api/status") {
          return jsonResponse({
            sarvam: false,
            llm: true,
            vision: true,
            db: "not_configured",
            dbLatencyMs: null,
          });
        }
        if (u === "/api/interpret") {
          // Mock wrong AI start_task classification that our client guard must reject
          return jsonResponse({
            intent: "start_task",
            guide_id: "uber_book_ride",
            command: null,
            matched_step_id: null,
            confidence: 0.95,
          });
        }
        return jsonResponse({}, 401);
      })
    );

    render(<HomePage />);

    // Wait for initial /api/status fetch
    await waitFor(() =>
      expect(
        vi.mocked(fetch).mock.calls.some(([u]) => String(u) === "/api/status")
      ).toBe(true)
    );

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "food book",
      confidence: 0.95,
      detectedLang: null,
      source: "browser",
    });

    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    const chip = await screen.findByTestId("proof-mode-chip");
    expect(chip).toHaveTextContent("route: guard-rejected");
    expect(chip).toHaveTextContent("stt: browser");
    expect(screen.queryByText(/Step 1 of/)).not.toBeInTheDocument();
  });

  it("shows one-line privacy receipt matching sent lines and Proof raw request body with zero image key", async () => {
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ onboarded: true, lang: "en", proofMode: true })
    );

    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "Order", confidence: 95, box: { x: 40, y: 200, width: 80, height: 28 } },
        { text: "Summary", confidence: 95, box: { x: 130, y: 200, width: 90, height: 28 } },
        { text: "Help", confidence: 96, box: { x: 40, y: 710, width: 65, height: 32 } },
      ],
      ms: 110,
    });

    const sentBodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
        if (String(url) === "/api/screen/ask") {
          const parsed = JSON.parse(String(init?.body ?? "{}")) as Record<
            string,
            unknown
          >;
          sentBodies.push(parsed);
          return jsonResponse({
            kind: "answer",
            reply_text: "Tap 'Help' at the bottom.",
            target_text: "Help",
            cannot_help: false,
          });
        }
        return jsonResponse({}, 404);
      })
    );

    render(
      <ScreenHelp
        imageBlob={new Blob(["fake-img"], { type: "image/png" })}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={true}
        sarvamAvailable={false}
        paired={false}
        proofMode={true}
      />
    );

    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "where is help" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByTestId("screen-ai-preview");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const receipt = await screen.findByTestId("screen-privacy-receipt");
    expect(sentBodies).toHaveLength(1);
    const actualSentLines = sentBodies[0].screenLines as unknown[];
    expect(receipt).toHaveTextContent(
      `Screenshot read on this phone. No image uploaded. ${actualSentLines.length} lines of screen text were sent after you tapped Send.`
    );

    expect(screen.getByTestId("screen-proof-sent")).toHaveTextContent(
      `sent: ${actualSentLines.length} text lines, 0 images`
    );

    const proofBodyEl = screen.getByTestId("screen-proof-body");
    const proofJson = JSON.parse(proofBodyEl.textContent ?? "{}") as Record<
      string,
      unknown
    >;
    expect("image" in proofJson).toBe(false);
    expect("image" in sentBodies[0]).toBe(false);

    // Check Tamil & Hindi localization formatting as well
    expect(formatScreenAskPrivacyReceipt("ta", actualSentLines.length)).toContain(
      String(actualSentLines.length)
    );
    expect(formatScreenAskPrivacyReceipt("hi", actualSentLines.length)).toContain(
      String(actualSentLines.length)
    );
  });

  it("shows family privacy receipt after sending a message to family", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ id: "alert-1", createdAt: new Date().toISOString() }, 201)
      )
    );

    render(<AskFamilyToTeach lang="en" requestText="pay electricity bill" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Ask my family to teach me" })
    );
    fireEvent.click(await screen.findByRole("button", { name: "Send" }));

    expect(
      await screen.findByText(
        "Your message was sent to your family. No screenshot was sent."
      )
    ).toBeInTheDocument();
  });
});
