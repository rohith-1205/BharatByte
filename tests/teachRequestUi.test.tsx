/**
 * UI tests for "Ask my family to teach me" (elder) and "Teach this" (family):
 *  - unknown request + paired -> button -> preview shows redacted text -> Send posts kind "teach"
 *  - unpaired -> no button; a scam request -> safety warning, no teach option
 *  - family teach card opens the teach screen prefilled; the AI draft is labelled and
 *    linted, never published without Approve; approving marks the alert seen.
 */
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ElderHome } from "@/components/ElderHome";
import type { FamilyHandoff } from "@/components/FamilyHandoff";

type ExpectFalse<T extends false> = T;
type _AssertNoDemoModeElderHome = ExpectFalse<
  "demoMode" extends keyof ComponentProps<typeof ElderHome> ? true : false
>;
type _AssertNoDemoModeFamilyHandoff = ExpectFalse<
  "demoMode" extends keyof ComponentProps<typeof FamilyHandoff> ? true : false
>;

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
  resetSarvamWarningState: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import FamilyPage from "@/app/family/page";
import HomePage from "@/app/page";
import PracticePage from "@/app/practice/page";
import { setFamilyGuides } from "@/lib/guides";

type FetchCall = { url: string; init?: RequestInit };

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

/** Elder phone fetch mock: paired (or not), with alerts recorded in `calls`. */
function stubElderFetch(paired: boolean, calls: FetchCall[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url);
      calls.push({ url: u, init });
      if (u === "/api/elder/me") {
        return paired
          ? jsonResponse({
              elderName: "Amma",
              language: "en",
              familyName: "Rajan Family",
            })
          : jsonResponse(
              { error: { code: "unauthorized", message: "Not paired." } },
              401,
            );
      }
      if (u === "/api/elder/guides") return jsonResponse([]);
      if (u === "/api/alerts") {
        return jsonResponse(
          { id: "alert-1", createdAt: new Date().toISOString() },
          201,
        );
      }
      return jsonResponse({ sarvam: false, llm: false, vision: false });
    }),
  );
}

/** Opens the voice helper and "says" one utterance. Returns the sheet region. */
async function sayToHelper(text: string) {
  fireEvent.click(screen.getByRole("button", { name: "Open BharatByte voice helper" }));
  const sheet = await screen.findByRole("region", {
    name: "Voice helper sheet",
  });
  speechMocks.listenOnce.mockResolvedValueOnce({ text, confidence: 0.95 });
  fireEvent.click(within(sheet).getByRole("button", { name: "Tap to speak" }));
  return sheet;
}

describe("Elder: Ask my family to teach me", () => {
  beforeEach(() => {
    localStorage.clear();
    setFamilyGuides([]);
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true, demoMode: false }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("paired: shows the button, previews the redacted text, and Send posts kind 'teach'", async () => {
    const calls: FetchCall[] = [];
    stubElderFetch(true, calls);
    render(<PracticePage />);
    await waitFor(() =>
      expect(calls.some((c) => c.url === "/api/elder/me")).toBe(true),
    );

    const sheet = await sayToHelper("check train timings for 98765432");
    const askBtn = await within(sheet).findByRole("button", {
      name: "Ask my family to teach me",
    });
    fireEvent.click(askBtn);

    // Preview shows exactly what will be sent (digits redacted), before anything is posted.
    expect(
      within(sheet).getByText("I'll send your family:"),
    ).toBeInTheDocument();
    const preview = within(sheet).getByTestId("teach-preview-text");
    expect(preview.textContent).toContain("check train timings for [REDACTED]");
    expect(preview.textContent).not.toContain("98765432");
    expect(calls.some((c) => c.url === "/api/alerts")).toBe(false);

    fireEvent.click(within(sheet).getByRole("button", { name: "Send" }));

    await within(sheet).findByText(
      "I've asked your family. When they teach me, it will appear here.",
    );
    const alertCall = calls.find((c) => c.url === "/api/alerts");
    expect(alertCall?.init?.method).toBe("POST");
    expect(JSON.parse(String(alertCall?.init?.body))).toEqual({
      kind: "teach",
      requestText: "check train timings for [REDACTED]",
    });
  });

  it("Cancel goes back without sending anything", async () => {
    const calls: FetchCall[] = [];
    stubElderFetch(true, calls);
    render(<PracticePage />);
    await waitFor(() =>
      expect(calls.some((c) => c.url === "/api/elder/me")).toBe(true),
    );

    const sheet = await sayToHelper("check train timings");
    fireEvent.click(
      await within(sheet).findByRole("button", {
        name: "Ask my family to teach me",
      }),
    );
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));

    expect(
      within(sheet).getByRole("button", { name: "Ask my family to teach me" }),
    ).toBeInTheDocument();
    expect(calls.some((c) => c.url === "/api/alerts")).toBe(false);
  });

  it("unpaired: keeps today's options and shows no teach button", async () => {
    const calls: FetchCall[] = [];
    stubElderFetch(false, calls);
    render(<PracticePage />);
    await waitFor(() =>
      expect(calls.some((c) => c.url === "/api/elder/me")).toBe(true),
    );

    const sheet = await sayToHelper("check train timings");
    await within(sheet).findByRole("group", { name: "Available tasks" });
    expect(
      within(sheet).queryByRole("button", {
        name: "Ask my family to teach me",
      }),
    ).not.toBeInTheDocument();
    expect(
      within(sheet).getByRole("button", { name: "Tell my family" }),
    ).toBeInTheDocument();
  });

  it("a request about an OTP shows the safety warning and no teach option", async () => {
    const calls: FetchCall[] = [];
    stubElderFetch(true, calls);
    render(<PracticePage />);
    await waitFor(() =>
      expect(calls.some((c) => c.url === "/api/elder/me")).toBe(true),
    );

    await sayToHelper("someone is asking for my OTP");
    const safetyCard = await screen.findByRole("region", {
      name: "Safety warning card",
    });
    expect(within(safetyCard).getByRole("alert")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Ask my family to teach me" }),
    ).not.toBeInTheDocument();
    expect(calls.some((c) => c.url === "/api/alerts")).toBe(false);
  });

  it("home ('/') paired: unknown request shows 'Ask my family to teach me' and tapping it previews \"I'll send your family: '<text>'\"", async () => {
    const calls: FetchCall[] = [];
    stubElderFetch(true, calls);
    render(<HomePage />);
    // Wait until the pairing check has finished (badge visible), not just started.
    expect(
      await screen.findByText(/Connected to Rajan Family/),
    ).toBeInTheDocument();

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "pay electricity bill",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    const askBtn = await screen.findByRole("button", {
      name: "Ask my family to teach me",
    });
    fireEvent.click(askBtn);

    expect(screen.getByText("I'll send your family:")).toBeInTheDocument();
    expect(screen.getByTestId("teach-preview-text")).toHaveTextContent(
      /^[‘']pay electricity bill[’']$/,
    );
    expect(calls.some((c) => c.url === "/api/alerts")).toBe(false);
  });

  it("home ('/'): if the elder speaks before the pairing check finishes, 'Ask my family to teach me' appears once it does", async () => {
    let releaseMe: () => void = () => {};
    const meGate = new Promise<void>((resolve) => {
      releaseMe = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: RequestInfo | URL) => {
        const u = String(url);
        if (u === "/api/elder/me") {
          await meGate;
          return jsonResponse({
            elderName: "Amma",
            language: "en",
            familyName: "Rajan Family",
          });
        }
        if (u === "/api/elder/guides") return jsonResponse([]);
        return jsonResponse({ sarvam: false, llm: false, vision: false });
      }),
    );
    render(<HomePage />);

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "pay electricity bill",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(
      await screen.findByText(/I don.t know that task yet/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Ask my family to teach me" }),
    ).toBeNull();

    releaseMe();
    expect(
      await screen.findByRole("button", { name: "Ask my family to teach me" }),
    ).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// Family side
// ---------------------------------------------------------------------------

const ELDER_ID = "elder-amma-1";
const ALERT_ID = "11111111-1111-4111-8111-111111111111";

function aiDraftResponse(safe: boolean) {
  const step = (
    id: string,
    text: string,
    next: string | null,
    words: string[],
  ) => ({
    step_id: id,
    screen: "real_app",
    target: null,
    instruction_text: { ta: text },
    simple_text: { ta: text },
    expected_screen_keywords: [],
    completion_signal: "user_says_done",
    next_step: next,
    target_words: words,
  });
  return {
    aiDraft: true,
    draft: {
      app_id: "irctc",
      guide_id: "fam_irctc_train",
      guide_version: "1",
      source: "family",
      languages: ["ta"],
      elder_id: ELDER_ID,
      title: { ta: "book train ticket" },
      start_phrases: ["book train ticket"],
      steps: [
        step("step_01", "IRCTC app-a thirandhu Login thodunga", "step_02", [
          "Login",
        ]),
        step(
          "step_02",
          safe ? "Book Ticket button thodunga" : "Unga OTP sollunga",
          null,
          ["Book Ticket"],
        ),
      ],
    },
    safety: safe
      ? { ok: true, problems: [] }
      : {
          ok: false,
          problems: [
            {
              stepIndex: 1,
              reason:
                "Step 2 asks to share an OTP or secret credential. BharatByte never asks for OTPs, PINs, passwords, or card details.",
            },
          ],
        },
  };
}

function stubFamilyFetch(llm: boolean, calls: FetchCall[], safeDraft = true) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      const u = String(url);
      calls.push({ url: u, init });
      if (u === "/api/status")
        return jsonResponse({ sarvam: false, llm, vision: false });
      if (u === "/api/family") {
        return jsonResponse({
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
        });
      }
      if (u === "/api/alerts") {
        return jsonResponse([
          {
            id: ALERT_ID,
            elderName: "Amma",
            elderId: ELDER_ID,
            kind: "teach",
            requestText: "book train ticket",
            summary: 'Amma wants to learn: "book train ticket"',
            createdAt: new Date().toISOString(),
            seen: false,
          },
        ]);
      }
      if (u.startsWith("/api/family/guides")) return jsonResponse([]);
      if (u === "/api/guides/compile")
        return jsonResponse(aiDraftResponse(safeDraft));
      if (u === "/api/guides" && init?.method === "POST") {
        const sent = JSON.parse(String(init.body)) as { guide: unknown };
        return jsonResponse(
          {
            id: "row-1",
            guideId: "fam_irctc_train",
            version: 1,
            status: "published",
            guide: sent.guide,
          },
          201,
        );
      }
      if (u === `/api/alerts/${ALERT_ID}/seen`)
        return jsonResponse({ ok: true });
      return jsonResponse({});
    }),
  );
}

describe("Family: Teach this from a teach alert", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("opens the teach screen prefilled; AI draft is labelled and linted; only Approve publishes and marks the alert seen", async () => {
    const calls: FetchCall[] = [];
    stubFamilyFetch(true, calls, false);
    render(<FamilyPage />);

    expect(
      await screen.findByText('Amma wants to learn: "book train ticket"'),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Teach this: book train ticket" }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: "Teach Amma a task",
    });
    expect(within(dialog).getByLabelText("Task title")).toHaveValue(
      "book train ticket",
    );
    expect(within(dialog).getByLabelText("App name")).toHaveValue("");

    // The family sets the app name, then asks AI to draft the steps.
    fireEvent.change(within(dialog).getByLabelText("App name"), {
      target: { value: "IRCTC" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Draft steps with AI" }),
    );

    await within(dialog).findByText(
      "AI draft - check every step on the real app before approving",
    );
    const compileCall = calls.find((c) => c.url === "/api/guides/compile");
    expect(JSON.parse(String(compileCall?.init?.body))).toMatchObject({
      elderId: ELDER_ID,
      language: "ta",
      app: "IRCTC",
      task: "book train ticket",
      draftWithAI: true,
    });

    // guideLint problems are shown and Approve stays disabled.
    expect(
      within(dialog).getByText(/Step 2 asks to share an OTP/),
    ).toBeInTheDocument();
    const approve = within(dialog).getByRole("button", {
      name: /Approve and send to Amma/,
    });
    expect(approve).toBeDisabled();
    expect(calls.some((c) => c.url === "/api/guides")).toBe(false);
    expect(calls.some((c) => c.url.endsWith("/seen"))).toBe(false);
  });

  it("a safe AI draft is still not published until the family taps Approve; Approve marks the alert seen", async () => {
    const calls: FetchCall[] = [];
    stubFamilyFetch(true, calls, true);
    render(<FamilyPage />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Teach this: book train ticket",
      }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Teach Amma a task",
    });
    fireEvent.change(within(dialog).getByLabelText("App name"), {
      target: { value: "IRCTC" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Draft steps with AI" }),
    );

    const approve = await within(dialog).findByRole("button", {
      name: /Approve and send to Amma/,
    });
    await waitFor(() => expect(approve).toBeEnabled());
    expect(within(dialog).getByLabelText("Step 1")).toHaveValue(
      "IRCTC app-a thirandhu Login thodunga",
    );
    // Nothing published yet.
    expect(calls.some((c) => c.url === "/api/guides")).toBe(false);

    fireEvent.click(approve);
    await within(dialog).findByText(/Amma can now ask for/);
    await waitFor(() =>
      expect(calls.some((c) => c.url === `/api/alerts/${ALERT_ID}/seen`)).toBe(
        true,
      ),
    );
    expect(calls.filter((c) => c.url === "/api/guides")).toHaveLength(1);
  });

  it("hides 'Draft steps with AI' when no LLM is configured", async () => {
    const calls: FetchCall[] = [];
    stubFamilyFetch(false, calls);
    render(<FamilyPage />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Teach this: book train ticket",
      }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Teach Amma a task",
    });
    expect(
      within(dialog).queryByRole("button", { name: "Draft steps with AI" }),
    ).not.toBeInTheDocument();
  });
});
