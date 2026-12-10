/**
 * Component tests for Family /family "Teach <name> a task" modal and "Taught tasks" management:
 * dictating/splitting steps, step-level unsafe errors disabling Approve, fixing to enable Approve,
 * Play step calling /api/tts in the parent's language, Approve calling POST /api/guides + celebration,
 * Edit saving a new version, Restore calling /restore, and Remove calling DELETE.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import FamilyPage from "@/app/family/page";
import { resetSarvamWarningState } from "@/lib/speech";

const ELDER_ID = "elder-amma-1";
const GUIDE_ROW_ID = "guide-row-1";

function makeDraftGuide(step1Text: string, targets: string[] = ["Search"]) {
  return {
    app_id: "youtube",
    guide_id: "fam_yt_search",
    guide_version: "1",
    source: "family",
    languages: ["ta"],
    elder_id: ELDER_ID,
    title: { ta: "Search song" },
    start_phrases: ["Search song", "YouTube", "YouTube Search song"],
    steps: [
      {
        step_id: "step_01",
        screen: "real_app",
        target: null,
        instruction_text: { ta: step1Text },
        simple_text: { ta: step1Text },
        expected_screen_keywords: [],
        completion_signal: "user_says_done",
        next_step: null,
        target_words: targets,
      },
    ],
  };
}

describe("Family Teach-it-once UI flow", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSarvamWarningState();
    vi.stubGlobal(
      "Audio",
      vi.fn().mockImplementation(() => {
        const instance: {
          play: () => Promise<void>;
          pause: () => void;
          removeAttribute: (name: string) => void;
          onended: (() => void) | null;
          onerror: (() => void) | null;
        } = {
          play: vi.fn(() => {
            setTimeout(() => instance.onended?.(), 0);
            return Promise.resolve();
          }),
          pause: vi.fn(),
          removeAttribute: vi.fn(),
          onended: null,
          onerror: null,
        };
        return instance;
      })
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("splits dictated text, shows unsafe error under exact step disabling Approve, re-enables on fix, calls /api/tts on Play, approves with celebration, and handles Edit, Restore, and Remove", async () => {
    const ttsRequests: Array<{ text: string; lang: string }> = [];
    const safeGuide = makeDraftGuide("mela irukkura Search-a thodunga", ["Search"]);
    let currentGuides: Array<Record<string, unknown>> = [];

    const fetchMock = vi.fn<typeof fetch>((url, init) => {
      const urlStr = String(url);

      if (urlStr === "/api/status") {
        return Promise.resolve(
          new Response(JSON.stringify({ sarvam: true, llm: false, vision: false }), {
            status: 200,
          })
        );
      }

      if (urlStr === "/api/tts" && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { text: string; lang: string };
        ttsRequests.push(body);
        return Promise.resolve(
          new Response(
            JSON.stringify({ audioBase64: "AQID", mimeType: "audio/wav" }),
            { status: 200 }
          )
        );
      }

      if (urlStr === "/api/family") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              family: { id: "fam1", name: "Rajan Family" },
              elders: [
                {
                  id: ELDER_ID,
                  displayName: "Amma",
                  language: "ta",
                  status: "paired",
                  pairedAt: new Date().toISOString(),
                },
              ],
            }),
            { status: 200 }
          )
        );
      }

      if (urlStr === "/api/alerts") {
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      }

      if (urlStr === `/api/family/guides?elderId=${ELDER_ID}`) {
        return Promise.resolve(
          new Response(JSON.stringify(currentGuides), { status: 200 })
        );
      }

      if (urlStr === "/api/guides/compile" && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as {
          dictatedText?: string;
          steps?: string[];
        };

        if (body.dictatedText) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                draft: {
                  ...safeGuide,
                  steps: [
                    safeGuide.steps[0],
                    {
                      step_id: "step_02",
                      screen: "real_app",
                      target: null,
                      instruction_text: { ta: "Unga OTP sollu apram Submit podu" },
                      simple_text: { ta: "Unga OTP sollu" },
                      expected_screen_keywords: [],
                      completion_signal: "user_says_done",
                      next_step: null,
                      target_words: ["Submit"],
                    },
                  ],
                },
                safety: {
                  ok: false,
                  problems: [
                    {
                      stepIndex: 1,
                      reason:
                        "Step 2 asks to share an OTP or secret credential. BharatByte never asks for OTPs, PINs, passwords, or card details.",
                    },
                  ],
                },
              }),
              { status: 200 }
            )
          );
        }

        const fixedText = body.steps?.[1] ?? "";
        const isStillUnsafe = /otp/i.test(fixedText);
        const draft = {
          ...safeGuide,
          steps: [
            safeGuide.steps[0],
            {
              step_id: "step_02",
              screen: "real_app",
              target: null,
              instruction_text: { ta: fixedText },
              simple_text: { ta: fixedText },
              expected_screen_keywords: [],
              completion_signal: "user_says_done",
              next_step: null,
              target_words: ["Play"],
            },
          ],
        };
        return Promise.resolve(
          new Response(
            JSON.stringify({
              draft,
              safety: isStillUnsafe
                ? {
                    ok: false,
                    problems: [
                      { stepIndex: 1, reason: "Step 2 asks for OTP." },
                    ],
                  }
                : { ok: true, problems: [] },
            }),
            { status: 200 }
          )
        );
      }

      if (urlStr === "/api/guides" && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { guide: typeof safeGuide };
        currentGuides = [
          {
            id: GUIDE_ROW_ID,
            guideId: body.guide.guide_id,
            elderId: ELDER_ID,
            app: "youtube",
            task: "Search song",
            language: "ta",
            status: "published",
            currentVersion: 1,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            currentGuide: body.guide,
            versions: [
              {
                version: 1,
                guideJson: body.guide,
                createdAt: new Date().toISOString(),
                approvedAt: new Date().toISOString(),
              },
            ],
          },
        ];
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: GUIDE_ROW_ID,
              guideId: body.guide.guide_id,
              version: 1,
              status: "published",
              guide: body.guide,
            }),
            { status: 201 }
          )
        );
      }

      if (
        urlStr === `/api/guides/${GUIDE_ROW_ID}/versions` &&
        init?.method === "POST"
      ) {
        const body = JSON.parse(String(init.body)) as { guide: typeof safeGuide };
        currentGuides = [
          {
            ...currentGuides[0],
            currentVersion: 2,
            currentGuide: body.guide,
            versions: [
              {
                version: 2,
                guideJson: body.guide,
                createdAt: new Date().toISOString(),
                approvedAt: new Date().toISOString(),
              },
              ...((currentGuides[0].versions as Array<Record<string, unknown>>) ?? []),
            ],
          },
        ];
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: GUIDE_ROW_ID,
              guideId: body.guide.guide_id,
              version: 2,
              guide: body.guide,
            }),
            { status: 201 }
          )
        );
      }

      if (
        urlStr === `/api/guides/${GUIDE_ROW_ID}/restore` &&
        init?.method === "POST"
      ) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: GUIDE_ROW_ID,
              guideId: safeGuide.guide_id,
              version: 3,
              guide: safeGuide,
            }),
            { status: 201 }
          )
        );
      }

      if (urlStr === `/api/guides/${GUIDE_ROW_ID}` && init?.method === "DELETE") {
        currentGuides = [];
        return Promise.resolve(
          new Response(JSON.stringify({ ok: true }), { status: 200 })
        );
      }

      return Promise.resolve(new Response("{}", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<FamilyPage />);

    // Wait for dashboard, open Guides, then the Teach button
    fireEvent.click(await screen.findByRole("button", { name: "Guides" }));
    const teachBtn = await screen.findByRole("button", {
      name: "Teach Amma a task",
    });
    fireEvent.click(teachBtn);

    const dialog = await screen.findByRole("dialog", {
      name: "Teach Amma a task",
    });

    // Step A: basics
    fireEvent.change(within(dialog).getByLabelText("App name"), {
      target: { value: "YouTube" },
    });
    fireEvent.change(within(dialog).getByLabelText("Task title"), {
      target: { value: "Search song" },
    });

    // Step B: dictate bulk block -> Split into steps
    fireEvent.change(within(dialog).getByLabelText("Say or type all the steps"), {
      target: {
        value:
          "mela irukkura Search-a thodunga apram Unga OTP sollu apram Submit podu",
      },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Split into steps" })
    );

    // Unsafe step error appears in rose and Approve stays disabled
    await waitFor(() => {
      expect(
        within(dialog).getByText(/Step 2 asks to share an OTP/i)
      ).toBeInTheDocument();
    });
    const approveBtn = within(dialog).getByRole("button", {
      name: "Approve and send to Amma",
    });
    expect(approveBtn).toBeDisabled();

    // Fix Step 2 and re-check -> Approve becomes enabled
    fireEvent.change(within(dialog).getByLabelText("Step 2"), {
      target: { value: "Paatu video-va Play pannunga" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Check this guide" })
    );

    await waitFor(() => {
      expect(approveBtn).not.toBeDisabled();
    });

    // Step C: Preview Play calls /api/tts in parent's Tamil language ("ta")
    fireEvent.click(within(dialog).getByRole("button", { name: "Play step 1" }));
    await waitFor(() => {
      expect(ttsRequests).toContainEqual({
        text: "mela irukkura Search-a thodunga",
        lang: "ta",
      });
    });

    // Approve -> calls POST /api/guides and shows celebration
    fireEvent.click(approveBtn);
    await waitFor(() => {
      expect(
        within(dialog).getByText("Amma can now ask for 'Search song'")
      ).toBeInTheDocument();
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    // Parent card "Taught tasks" shows Search song v1
    expect(await screen.findByText("Taught tasks")).toBeInTheDocument();
    expect(screen.getByText("Search song")).toBeInTheDocument();
    expect(screen.getByText("v1")).toBeInTheDocument();

    // Edit -> check -> approve saves new version (v2)
    fireEvent.click(screen.getByRole("button", { name: "Edit Search song" }));
    await screen.findByRole("heading", { name: "Edit 'Search song'" });
    const editDialog = screen.getByRole("dialog", {
      name: "Teach Amma a task",
    });
    fireEvent.click(
      within(editDialog).getByRole("button", { name: "Check this guide" })
    );
    const approveEditBtn = await within(editDialog).findByRole("button", {
      name: "Approve and send to Amma",
    });
    await waitFor(() => expect(approveEditBtn).not.toBeDisabled());
    fireEvent.click(approveEditBtn);
    await waitFor(() => {
      expect(
        within(editDialog).getByText("Amma can now ask for 'Search song'")
      ).toBeInTheDocument();
    });
    fireEvent.click(within(editDialog).getByRole("button", { name: "Done" }));

    // Restore previous version -> calls /restore
    fireEvent.click(
      screen.getByRole("button", {
        name: "Restore previous version of Search song",
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "Restore v1" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/guides/${GUIDE_ROW_ID}/restore`,
        expect.objectContaining({ method: "POST" })
      );
    });

    // Remove -> calls DELETE /api/guides/<id>
    fireEvent.click(screen.getByRole("button", { name: "Remove Search song" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/guides/${GUIDE_ROW_ID}`,
        expect.objectContaining({ method: "DELETE" })
      );
    });
  });
});
