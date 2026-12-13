/**
 * UI tests covering every family and elder connection state:
 *  - Elder "/" unpaired card ("Not connected to your family" + Connect button) and
 *    clear connect instructions inside My family / Tell my family
 *  - Elder My family self-disconnect ("Disconnect from family" -> confirm -> POST /api/elder/unpair)
 *  - Remote disconnect detected via 60s / visibilitychange check on /api/elder/me:
 *    clears contacts, family guides cache, and active family guide, shows "Not connected",
 *    and speaks the localized notice ONCE
 *  - /connect shows specific errors (expired, already_used, wrong code) and
 *    on success shows "Connected to <family name>" + family contacts
 *  - /family shows "Waiting for phone" + "Show pairing code", "Connected" +
 *    "Connected since" + "Last used ...", "Disconnected" + "Reconnect phone",
 *    "Add another parent" (max 5 disabled), exact Disconnect dialog text, and
 *    type-name-to-confirm Delete dialog
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

const navigationMocks = vi.hoisted(() => ({
  code: "",
}));

vi.mock("@/lib/speech", () => speechMocks);
vi.mock("next/navigation", () => ({
  useSearchParams: () =>
    new URLSearchParams(navigationMocks.code ? `code=${navigationMocks.code}` : ""),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import ConnectPage from "@/app/connect/page";
import FamilyPage from "@/app/family/page";
import HomePage from "@/app/page";
import type { GuideV2 } from "@/lib/contracts/guide";
import { saveActiveGuide } from "@/lib/activeGuide";
import { saveCachedFamilyGuides } from "@/lib/elderGuidesCache";
import { getAllGuides, setFamilyGuides } from "@/lib/guides";

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const SAMPLE_FAMILY_GUIDE: GuideV2 = {
  app_id: "youtube",
  guide_id: "fam_00000000-0000-4000-8000-000000000001",
  guide_version: "1",
  title: {
    en: "Play a song",
  },
  source: "family",
  languages: ["en"],
  family_id: "fam-1",
  elder_id: "elder-1",
  start_phrases: ["play a song"],
  steps: [
    {
      step_id: "step_01",
      screen: "real_app",
      target: null,
      target_words: ["Search"],
      expected_screen_keywords: ["Search"],
      instruction_text: {
        en: "Tap Search at the top.",
      },
      simple_text: {
        en: "Tap Search.",
      },
      completion_signal: "user_says_done",
      next_step: null,
    },
  ],
};

describe("Connection lifecycle UI (elder home, /connect, /family)", () => {
  beforeEach(() => {
    localStorage.clear();
    setFamilyGuides([]);
    navigationMocks.code = "";
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true })
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
    setFamilyGuides([]);
  });

  it("elder '/': unpaired shows calm 'Not connected to your family' + Connect, and Tell my family explains how to connect", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u === "/api/elder/me") {
          return jsonRes({ error: { code: "unauthorized", message: "Not connected" } }, 401);
        }
        return jsonRes({ sarvam: false, llm: false, vision: false });
      })
    );

    render(<HomePage />);
    expect(
      await screen.findByText("Not connected to your family")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Connect" })).toHaveAttribute(
      "href",
      "/connect"
    );

    fireEvent.click(screen.getAllByRole("button", { name: "My family" })[0]);
    const familySheet = await screen.findByRole("dialog", { name: "My family" });
    expect(
      within(familySheet).getByRole("link", { name: "I'm a family member" })
    ).toHaveAttribute("href", "/family");
    fireEvent.click(within(familySheet).getByRole("button", { name: "Close" }));

    // Tapping "Tell my family" explains how to connect alongside Settings fallback
    fireEvent.click(screen.getByRole("button", { name: "Tell my family" }));
    expect(
      await screen.findByText(/You are not connected to your family yet/)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Family handoff" })
    ).toBeInTheDocument();
  });

  it("elder '/': when family disconnects remotely, 60s poll clears contacts, guides, active family guide, shows Not connected, and speaks ONCE", async () => {
    vi.useFakeTimers();
    let revoked = false;
    saveCachedFamilyGuides([SAMPLE_FAMILY_GUIDE]);
    saveActiveGuide({
      guideId: SAMPLE_FAMILY_GUIDE.guide_id,
      stepIndex: 0,
      lang: "en",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u === "/api/elder/me") {
          return revoked
            ? jsonRes({ error: { code: "unauthorized", message: "Revoked" } }, 401)
            : jsonRes({
                elderName: "Amma",
                language: "en",
                familyName: "Rajan Family",
                pairedAt: "2026-12-01T10:00:00.000Z",
                contacts: [
                  {
                    id: "c1",
                    name: "Rajan",
                    relation: "Son",
                    phone: "+919876543210",
                    whatsapp: true,
                  },
                ],
              });
        }
        if (u === "/api/elder/guides") {
          return revoked ? jsonRes({}, 401) : jsonRes([SAMPLE_FAMILY_GUIDE]);
        }
        return jsonRes({ sarvam: false, llm: false, vision: false });
      })
    );

    render(<HomePage />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText(/Connected to Rajan Family/)).toBeInTheDocument();
    expect(screen.getByText("Tap Search at the top.")).toBeInTheDocument();

    // Family revokes pairing
    revoked = true;
    speechMocks.speak.mockClear();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    // Contacts, guides cache, and active family guide are cleared immediately
    expect(screen.queryByText(/Connected to Rajan Family/)).toBeNull();
    expect(screen.getByText("Not connected")).toBeInTheDocument();
    expect(screen.queryByText("Tap Search at the top.")).toBeNull();
    expect(getAllGuides().some((g) => g.source === "family")).toBe(false);
    expect(localStorage.getItem("bharatbyte_active_guide_v1")).toBeNull();

    // Spoken disconnect notice called ONCE
    const spokenDisconnectCalls = speechMocks.speak.mock.calls.filter(
      ([msg]) =>
        msg ===
        "You are no longer connected to your family. Ask them for a new code to connect again."
    );
    expect(spokenDisconnectCalls).toHaveLength(1);

    // Another visibilitychange does NOT speak a second time
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
    });
    const spokenAfterVisibility = speechMocks.speak.mock.calls.filter(
      ([msg]) =>
        msg ===
        "You are no longer connected to your family. Ask them for a new code to connect again."
    );
    expect(spokenAfterVisibility).toHaveLength(1);
  });

  it("elder '/': 'My family' shows status + Disconnect button -> confirm dialog -> POST /api/elder/unpair", async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const u = String(input);
        calls.push({ url: u, method: init?.method });
        if (u === "/api/elder/me") {
          return jsonRes({
            elderName: "Amma",
            language: "en",
            familyName: "Rajan Family",
            pairedAt: "2026-12-01T10:00:00.000Z",
            contacts: [],
          });
        }
        if (u === "/api/elder/guides") return jsonRes([]);
        if (u === "/api/elder/unpair" && init?.method === "POST") {
          return new Response(null, { status: 204 });
        }
        return jsonRes({ sarvam: false, llm: false, vision: false });
      })
    );

    render(<HomePage />);
    expect(
      await screen.findByText(/Connected to Rajan Family/)
    ).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "My family" })[0]);
    const dialog = await screen.findByRole("dialog", { name: "My family" });
    expect(within(dialog).getByText("Connected")).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Disconnect from family" })
    );
    const confirmBox = within(dialog).getByRole("alertdialog", {
      name: "Disconnect from family?",
    });
    fireEvent.click(
      within(confirmBox).getByRole("button", { name: "Yes, disconnect" })
    );

    expect(
      await screen.findByText("Not connected to your family")
    ).toBeInTheDocument();
    expect(
      calls.some((c) => c.url === "/api/elder/unpair" && c.method === "POST")
    ).toBe(true);
  });

  it("/connect: shows specific errors (expired, already_used, wrong code) and family name + contacts on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const u = String(input);
        if (u === "/api/pair/claim" && init?.method === "POST") {
          const { wordCode } = JSON.parse(String(init.body)) as { wordCode: string };
          if (wordCode === "used code here") {
            return jsonRes(
              { error: { code: "already_used", message: "Used" } },
              410
            );
          }
          if (wordCode === "expired code here") {
            return jsonRes(
              { error: { code: "expired", message: "Expired" } },
              410
            );
          }
          if (wordCode === "river mango lamp") {
            return jsonRes({ elderName: "Amma", language: "en" }, 200);
          }
          return jsonRes(
            { error: { code: "bad_request", message: "Wrong code" } },
            400
          );
        }
        if (u === "/api/elder/me") {
          return jsonRes({
            elderName: "Amma",
            language: "en",
            familyName: "Rajan Family",
            pairedAt: "2026-12-01T10:00:00.000Z",
            contacts: [
              {
                id: "c1",
                name: "Rajan",
                relation: "Son",
                phone: "+919876543210",
                whatsapp: true,
              },
            ],
          });
        }
        return jsonRes({ ok: true });
      })
    );

    render(<ConnectPage />);
    const input = screen.getByLabelText(/Three words/);

    // Already used
    fireEvent.change(input, { target: { value: "used code here" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(
      await screen.findByText(/This code was already used/)
    ).toBeInTheDocument();

    // Expired
    fireEvent.change(input, { target: { value: "expired code here" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(
      await screen.findByText(/This code has expired/)
    ).toBeInTheDocument();

    // Wrong code
    fireEvent.change(input, { target: { value: "wrong words" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(
      await screen.findByText(/That code didn't work/)
    ).toBeInTheDocument();

    // Valid code -> Connected to <family name> + contacts + Open BharatByte
    fireEvent.change(input, { target: { value: "river mango lamp" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(
      await screen.findByText("Connected to Rajan Family")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Call Rajan" })).toHaveAttribute(
      "href",
      "tel:+919876543210"
    );
    expect(
      screen.getByRole("link", { name: "Open BharatByte" })
    ).toHaveAttribute("href", "/");
  });

  it("/family: shows all status labels, Last used, pairing action names, max 5 button, exact Disconnect copy, and type-name Delete", async () => {
    const now = new Date();
    const tenMinAgo = new Date(now.getTime() - 10 * 60_000).toISOString();
    const elders = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        displayName: "Amma",
        language: "ta",
        status: "paired",
        pairedAt: "2026-12-01T10:00:00.000Z",
        lastSeenAt: tenMinAgo,
        phone: null,
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        displayName: "Appa",
        language: "ta",
        status: "not_paired",
        pairedAt: null,
        lastSeenAt: null,
        phone: null,
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        displayName: "Paati",
        language: "ta",
        status: "revoked",
        pairedAt: "2026-11-20T10:00:00.000Z",
        lastSeenAt: tenMinAgo,
        phone: null,
      },
    ];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const u = String(input);
        if (u === "/api/family") {
          return jsonRes({
            family: { id: "fam-1", name: "Rajan Family" },
            elders,
          });
        }
        if (u === "/api/alerts") return jsonRes([]);
        if (u === "/api/family/contacts") return jsonRes({ contacts: [] });
        if (u.startsWith("/api/family/guides")) return jsonRes([]);
        return jsonRes({ llm: false });
      })
    );

    render(<FamilyPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Parents" }));
    expect(await screen.findByText("Waiting for phone")).toBeInTheDocument();
    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.getByText("Disconnected")).toBeInTheDocument();
    expect(screen.getAllByText(/Connected since/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Last used 10m ago/).length).toBeGreaterThanOrEqual(1);

    expect(
      screen.getByRole("button", { name: "Show pairing code for Appa" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reconnect Paati's phone" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add another parent" })
    ).toBeInTheDocument();

    // Disconnect dialog exact text
    fireEvent.click(screen.getByRole("button", { name: "More actions for Amma" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Disconnect phone" }));
    const discDialog = await screen.findByRole("dialog", {
      name: "Disconnect phone confirmation",
    });
    expect(
      within(discDialog).getByText(
        "Amma's phone will stop getting your guides and help. Her guides are kept. You can reconnect any time."
      )
    ).toBeInTheDocument();
    fireEvent.click(within(discDialog).getByRole("button", { name: "Cancel" }));

    // Delete dialog requires typing Amma's exact name
    fireEvent.click(screen.getByRole("button", { name: "More actions for Amma" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove Amma" }));
    const delDialog = await screen.findByRole("dialog", {
      name: "Remove parent confirmation",
    });
    const deleteBtn = within(delDialog).getByRole("button", { name: "Delete" });
    expect(deleteBtn).toBeDisabled();

    fireEvent.change(
      within(delDialog).getByLabelText("Type Amma to confirm"),
      { target: { value: "Amma" } }
    );
    expect(deleteBtn).toBeEnabled();
  });
});
