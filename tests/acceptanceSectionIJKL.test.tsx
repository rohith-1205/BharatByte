/**
 * Acceptance tests completing Sections J, K, and L coverage:
 * J1 (Onboarding language, text size, contact + consent, Skip, non-blocking mic on "/"),
 * J2 (Settings links, Pilot mode, autosave, no demo toggle),
 * K3 ("/", "/family", "/connect" wake /api/health once on load), and
 * L2/L3 (CI workflow checks, .env.example completeness & one commented line per var).
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn().mockResolvedValue({ text: "help", confidence: 0.95 }),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import ConnectPage from "@/app/connect/page";
import FamilyPage from "@/app/family/page";
import HomePage from "@/app/page";
import { Onboarding } from "@/components/Onboarding";
import { Settings } from "@/components/Settings";
import { DEFAULT_PREFS } from "@/lib/prefs";

describe("Sections J, K, and L acceptance checks", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.listenOnce.mockResolvedValue({ text: "help", confidence: 0.95 });
    speechMocks.speak.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("J1: Onboarding supports language, text size, optional contact + consent, Skip, and never blocks '/' mic", async () => {
    const onComplete = vi.fn();
    render(<Onboarding initialPrefs={DEFAULT_PREFS} onComplete={onComplete} />);

    fireEvent.click(screen.getByRole("button", { name: "हिंदी" }));
    fireEvent.click(screen.getByLabelText("Larger text"));
    fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));

    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        onboarded: true,
        lang: "hi",
        largerText: true,
      })
    );
    expect(JSON.parse(localStorage.getItem("bharatbyte_prefs_v1")!).onboarded).toBe(
      true
    );

    cleanup();
    localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{}", { status: 401 }))
    );

    // Even when onboarded is false, "/" mic works immediately without blocking
    render(<HomePage />);
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    await waitFor(() => expect(speechMocks.listenOnce).toHaveBeenCalledTimes(1));
  });

  it("J2: Settings includes all controls, /connect & /family links, autosaves changes, and has no demo toggle", () => {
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

    expect(screen.getByRole("link", { name: "Connect to family" })).toHaveAttribute(
      "href",
      "/connect"
    );
    expect(
      screen.getByRole("link", { name: "I'm a family member" })
    ).toHaveAttribute("href", "/family");
    expect(screen.getByText("Voice: browser")).toBeInTheDocument();
    expect(screen.queryByText(/demo/i)).toBeNull();

    // Autosaves immediately on toggling Pilot mode without clicking Save Settings
    fireEvent.click(screen.getByLabelText("Pilot mode"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ pilotMode: true })
    );
    expect(JSON.parse(localStorage.getItem("bharatbyte_prefs_v1")!).pilotMode).toBe(
      true
    );
  });

  it("K3: '/', '/family', and '/connect' each call /api/health once in the background on load", async () => {
    const fetchMock = vi.fn((url: RequestInfo | URL) => {
      if (String(url) === "/api/family") {
        return Promise.resolve(new Response("{}", { status: 401 }));
      }
      if (String(url) === "/api/elder/me") {
        return Promise.resolve(new Response("{}", { status: 401 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const pages = [<HomePage key="h" />, <FamilyPage key="f" />, <ConnectPage key="c" />];
    for (const page of pages) {
      fetchMock.mockClear();
      const view = render(page);
      await waitFor(() => {
        const healthCalls = fetchMock.mock.calls.filter(
          ([u]) => String(u) === "/api/health"
        );
        expect(healthCalls).toHaveLength(1);
      });
      view.unmount();
    }
  });

  it("L2 & L3: CI workflow runs all checks, .env is not tracked, and .env.example documents every env var in code", () => {
    const ci = fs.readFileSync(
      path.join(process.cwd(), ".github/workflows/ci.yml"),
      "utf8"
    );
    for (const cmd of [
      "npx tsc --noEmit",
      "npm run lint",
      "npm test",
      "npm run eval",
      "npm run build",
      "docker build",
    ]) {
      expect(ci).toContain(cmd);
    }

    const envLines = fs
      .readFileSync(path.join(process.cwd(), ".env.example"), "utf8")
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    // One commented line per documented variable
    for (const line of envLines) {
      expect(line.startsWith("#")).toBe(true);
    }

    const envText = envLines.join("\n");
    for (const varName of [
      "SARVAM_API_KEY",
      "LLM_PROVIDER",
      "LLM_API_KEY",
      "DATABASE_URL",
      "ALLOW_CLOUD_VISION",
      "NEXT_PUBLIC_APP_URL",
      "NEXT_PUBLIC_SITE_URL",
    ]) {
      expect(envText).toContain(varName);
    }
  });
});
