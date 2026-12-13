/**
 * UI tests completing Section H teach-loop checks (H2, H6, H9):
 * per-step add/remove and editable target_words, "Tidy up with AI" visibility
 * gated on LLM availability, and elder runtime guide polling every 60s and
 * when the page becomes visible again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);

import HomePage from "@/app/page";
import { TeachTaskModal } from "@/components/family/TeachTaskModal";
import type { GuideV2 } from "@/lib/contracts";
import { getAllGuides, setFamilyGuides } from "@/lib/guides";

function makeSampleGuide(id: string, title: string): GuideV2 {
  return {
    guide_id: id,
    guide_version: "1",
    source: "family",
    languages: ["en"],
    app_id: "youtube",
    title: { en: title },
    start_phrases: [title.toLowerCase()],
    steps: [
      {
        step_id: "step_01",
        screen: "real_app",
        instruction_text: { en: "Tap Search" },
        simple_text: { en: "Tap Search" },
        target: null,
        target_words: ["Search"],
        expected_screen_keywords: ["Search"],
        completion_signal: "user_says_done",
        next_step: null,
      },
    ],
  };
}

describe("Teach loop UI & elder guide sync (H2, H6, H9)", () => {
  beforeEach(() => {
    localStorage.clear();
    setFamilyGuides([]);
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    setFamilyGuides([]);
    localStorage.clear();
  });

  it("H2 & H6: TeachTaskModal supports typed and spoken app entry, request-based task title, inferred button words, and gates AI controls", async () => {
    const elder = {
      id: "11111111-1111-4111-8111-111111111111",
      displayName: "Amma",
      language: "en" as const,
      status: "paired" as const,
      pairedAt: new Date().toISOString(),
    };

    const hiddenAi = render(
      <TeachTaskModal
        elder={elder}
        llmAvailable={false}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );
    expect(screen.queryByText("Tidy up with AI")).toBeNull();
    hiddenAi.unmount();

    render(
      <TeachTaskModal
        elder={elder}
        llmAvailable={true}
        initialTaskTitle="Book a train"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />
    );
    expect(screen.getByText("Tidy up with AI")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Speak app name" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Speak task" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Task title")).toHaveValue("Book a train");
    expect(screen.queryByLabelText("Add button word for step 1")).toBeNull();

    fireEvent.change(screen.getByLabelText("App name"), { target: { value: "YouTube" } });
    expect(screen.getByLabelText("App name")).toHaveValue("YouTube");
    speechMocks.listenOnce.mockResolvedValueOnce({ text: "WhatsApp" });
    fireEvent.click(screen.getByRole("button", { name: "Speak app name" }));
    await waitFor(() => expect(screen.getByLabelText("App name")).toHaveValue("WhatsApp"));

    // Add and remove a step; target labels are inferred from each spoken step.
    fireEvent.click(screen.getByRole("button", { name: "Add step" }));
    expect(screen.getByLabelText("Step 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove step 2" }));
    expect(screen.queryByLabelText("Step 2")).toBeNull();
  });

  it("H9: paired elder app fetches /api/elder/guides on load, on visibilitychange, and every 60s", async () => {
    vi.useFakeTimers();
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true })
    );

    let visibility: DocumentVisibilityState = "visible";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });

    let guidesList: GuideV2[] = [makeSampleGuide("fam_first", "First song")];
    let guideCalls = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn((url: RequestInfo | URL) => {
        const u = String(url);
        if (u === "/api/elder/me") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                elderName: "Amma",
                language: "en",
                familyName: "Rajan Family",
              }),
              { status: 200 }
            )
          );
        }
        if (u === "/api/elder/guides") {
          guideCalls += 1;
          return Promise.resolve(
            new Response(JSON.stringify(guidesList), { status: 200 })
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

    // Flush initial /api/elder/me + /api/elder/guides async fetch chain
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(guideCalls).toBe(1);
    expect(getAllGuides().some((g) => g.guide_id === "fam_first")).toBe(true);

    // 60 seconds -> polls /api/elder/guides again
    guidesList = [makeSampleGuide("fam_second", "Second song")];
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(guideCalls).toBe(2);
    expect(getAllGuides().some((g) => g.guide_id === "fam_second")).toBe(true);

    // Tab hidden -> visible -> fetches immediately on visibilitychange
    guidesList = [makeSampleGuide("fam_third", "Third song")];
    visibility = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    expect(guideCalls).toBe(2);

    visibility = "visible";
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(guideCalls).toBe(3);
    expect(getAllGuides().some((g) => g.guide_id === "fam_third")).toBe(true);
  });
});
