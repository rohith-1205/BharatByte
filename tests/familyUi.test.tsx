/**
 * Component tests for /family, PairingScreen, /connect, HomePage connected badge,
 * Settings pairing links, and mutating JSON fetch invariants (all fetch mocked).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

const navMocks = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
}));

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => false),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => navMocks.searchParams,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/lib/speech", () => speechMocks);

import ConnectPage from "@/app/connect/page";
import FamilyPage from "@/app/family/page";
import HomePage from "@/app/page";

function assertAllMutationsUseJson(
  calls: Array<[RequestInfo | URL, RequestInit?]>
) {
  for (const [, init] of calls) {
    const method = (init?.method ?? "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      expect(["POST", "DELETE"]).toContain(method);
      const headers = new Headers(init?.headers);
      expect(headers.get("content-type")).toBe("application/json");
    }
  }
}

describe("Family & Connect UI flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navMocks.searchParams = new URLSearchParams();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("/family: 401 shows login, Create family account submits POST /api/family/signup", async () => {
    let signedIn = false;
    const fetchMock = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      const path = String(url);
      if (path === "/api/family" && (!init?.method || init.method === "GET")) {
        if (!signedIn) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: { code: "unauthorized", message: "Sign in required" },
              }),
              { status: 401 }
            )
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              family: { id: "fam-1", name: "Rohith's family" },
              account: { email: "rohith@example.com", hasLogin: true },
              elders: [],
            }),
            { status: 200 }
          )
        );
      }

      if (path === "/api/family/signup" && init?.method === "POST") {
        signedIn = true;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              family: { id: "fam-1", name: "Rohith's family" },
              recoveryCode: "mango-river-lamp-tiger-42",
            }),
            { status: 201 }
          )
        );
      }

      return Promise.resolve(new Response("{}", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<FamilyPage />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Create family account" })
    );
    fireEvent.change(await screen.findByLabelText("Family name"), {
      target: { value: "Rohith's family" },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "rohith@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "chai-and-dosa-2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create my family account" }));

    expect(await screen.findByTestId("recovery-code")).toHaveTextContent(
      "mango-river-lamp-tiger-42"
    );
    fireEvent.click(screen.getByLabelText("I have saved it"));
    fireEvent.click(
      screen.getByRole("button", { name: "Continue to family dashboard" })
    );

    expect(await screen.findByText("Rohith's family")).toBeInTheDocument();
    assertAllMutationsUseJson(
      fetchMock.mock.calls as Array<[RequestInfo | URL, RequestInit?]>
    );
  });

  it("/family: 503 shows the friendly not-configured card", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: "not_configured",
              message: "Family features need a database.",
            },
          }),
          { status: 503 }
        )
      )
    );

    render(<FamilyPage />);

    expect(
      await screen.findByText(
        "Family features need the database. They are not switched on here."
      )
    ).toBeInTheDocument();
  });

  it("/family: renders all 3 status badges and validates/submits Add a parent with language", async () => {
    const elders = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        displayName: "Amma",
        language: "ta",
        status: "paired",
        pairedAt: "2026-12-01T10:00:00Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        displayName: "Appa",
        language: "en",
        status: "not_paired",
        pairedAt: null,
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        displayName: "Dadi",
        language: "hi",
        status: "revoked",
        pairedAt: "2026-11-20T10:00:00Z",
      },
    ];

    const fetchMock = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      const path = String(url);
      if (path === "/api/family") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              family: { id: "fam-1", name: "Patel Family" },
              elders,
            }),
            { status: 200 }
          )
        );
      }
      if (path === "/api/family/elders" && init?.method === "POST") {
        const parsed = JSON.parse(String(init.body)) as {
          displayName: string;
          language: string;
        };
        const created = {
          id: "44444444-4444-4444-8444-444444444444",
          displayName: parsed.displayName,
          language: parsed.language,
          status: "not_paired",
          pairedAt: null,
        };
        elders.push(created);
        return Promise.resolve(
          new Response(JSON.stringify(created), { status: 201 })
        );
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<FamilyPage />);

    expect(await screen.findByText("Patel Family")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Parents" }));
    expect(screen.getByText(/^Connected$/)).toBeInTheDocument();
    expect(screen.getByText("Waiting for phone")).toBeInTheDocument();
    expect(screen.getByText("Disconnected")).toBeInTheDocument();

    // Open Add a parent sheet and test empty-name validation first
    fireEvent.click(screen.getByRole("button", { name: "Add another parent" }));
    fireEvent.click(screen.getByRole("button", { name: "Save parent" }));

    expect(
      await screen.findByText(
        "Please enter a name between 1 and 40 characters."
      )
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Nani" },
    });
    fireEvent.click(screen.getByRole("button", { name: "हिंदी (Hindi)" }));
    fireEvent.click(screen.getByRole("button", { name: "Save parent" }));

    expect(await screen.findByText("Nani")).toBeInTheDocument();
    const elderPost = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url) === "/api/family/elders" && init?.method === "POST"
    );
    expect(elderPost).toBeDefined();
    expect(JSON.parse(String(elderPost?.[1]?.body))).toEqual({
      displayName: "Nani",
      language: "hi",
    });
    assertAllMutationsUseJson(
      fetchMock.mock.calls as Array<[RequestInfo | URL, RequestInit?]>
    );
  });

  it("Pairing screen shows QR & word code, handles countdown expiry, detects paired status on poll, and stops polling on close", async () => {
    vi.useFakeTimers();
    const baseTime = new Date("2026-12-09T10:00:00.000Z");
    vi.setSystemTime(baseTime);

    let pollPaired = false;
    const fetchMock = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      const path = String(url);
      if (path === "/api/family") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              family: { id: "fam-1", name: "Test Family" },
              elders: [
                {
                  id: "elder-1",
                  displayName: "Amma",
                  language: "ta",
                  status: pollPaired ? "paired" : "not_paired",
                  pairedAt: pollPaired ? new Date().toISOString() : null,
                },
              ],
            }),
            { status: 200 }
          )
        );
      }
      if (path === "/api/pair" && init?.method === "POST") {
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
        return Promise.resolve(
          new Response(
            JSON.stringify({
              wordCode: "river-mango-lamp",
              qrPayload: "http://localhost:3000/connect?code=river-mango-lamp",
              expiresAt,
            }),
            { status: 201 }
          )
        );
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<FamilyPage />);

    // Flush initial loadDashboard
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole("button", { name: "Parents" }));
    const connectBtn = screen.getByRole("button", {
      name: "Show pairing code for Amma",
    });
    await act(async () => {
      fireEvent.click(connectBtn);
      await Promise.resolve();
      await Promise.resolve();
    });

    // QR image & 3-word code rendered
    expect(screen.getByAltText("QR code for Amma")).toHaveAttribute(
      "src",
      expect.stringContaining("data:image/svg+xml")
    );
    expect(screen.getByText("river-mango-lamp")).toBeInTheDocument();

    // Advance 10 minutes -> expired message + Make a new code
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000 + 1000);
    });
    expect(screen.getByText("This code has expired")).toBeInTheDocument();

    // Click Make a new code, then verify polling switches to paired success
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Make a new code" }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText("river-mango-lamp")).toBeInTheDocument();

    pollPaired = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    expect(screen.getByText("Amma's phone is connected")).toBeInTheDocument();

    // Close pairing screen; dashboard shows Connected badge and only the 3s dashboard poll runs
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      await Promise.resolve();
    });
    expect(screen.getByText(/^Connected$/)).toBeInTheDocument();
    const countFamilyPolls = () =>
      fetchMock.mock.calls.filter(([url]) => String(url) === "/api/family")
        .length;
    const callCountAfterClose = countFamilyPolls();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000);
    });
    expect(countFamilyPolls()).toBe(callCountAfterClose + 3);

    assertAllMutationsUseJson(
      fetchMock.mock.calls as Array<[RequestInfo | URL, RequestInit?]>
    );
  });

  it("/connect: prefills ?code=, switches to returned language on success, and renders 410, 400, 429 errors", async () => {
    navMocks.searchParams = new URLSearchParams("code=lotus-breeze-lamp");

    let mode: "410" | "400" | "429" | "200" = "410";
    const fetchMock = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      if (String(url) === "/api/pair/claim" && init?.method === "POST") {
        if (mode === "410") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: { code: "expired", message: "Expired" },
              }),
              { status: 410 }
            )
          );
        }
        if (mode === "400") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: { code: "bad_request", message: "Bad code" },
              }),
              { status: 400 }
            )
          );
        }
        if (mode === "429") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: { code: "rate_limited", message: "Slow down" },
              }),
              { status: 429 }
            )
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({ elderName: "Amma", language: "ta" }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<ConnectPage />);
    expect(screen.getByText("lotus-breeze-lamp")).toBeInTheDocument();

    // 410
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(
      await screen.findByText(
        "This code has expired. Ask your family to make a new one."
      )
    ).toBeInTheDocument();

    // 400
    mode = "400";
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(
      await screen.findByText(
        "That code didn't work. Please check the three words."
      )
    ).toBeInTheDocument();

    // 429
    mode = "429";
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(
      await screen.findByText("Please wait a minute and try again.")
    ).toBeInTheDocument();

    // 200 -> switches to Tamil ("ta") message + Open BharatByte link
    mode = "200";
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(
      await screen.findByText("நீங்கள் உங்கள் குடும்பத்துடன் இணைந்துவிட்டீர்கள்")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open BharatByte" })
    ).toHaveAttribute("href", "/");

    assertAllMutationsUseJson(
      fetchMock.mock.calls as Array<[RequestInfo | URL, RequestInit?]>
    );
  });

  it("Home shows 'Connected to <familyName>' badge only when /api/elder/me returns 200, and exposes links in Settings", async () => {
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({
        onboarded: true,
        lang: "en",
        contactName: "",
        contactPhone: "",
        contactConsent: false,
        demoMode: false,
      })
    );

    // 1. 401 -> no badge shown
    vi.stubGlobal(
      "fetch",
      vi.fn((url: RequestInfo | URL) => {
        if (String(url).includes("/api/status")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ sarvam: false, llm: false, vision: false }),
              { status: 200 }
            )
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: "unauthorized", message: "Not paired" },
            }),
            { status: 401 }
          )
        );
      })
    );

    const { unmount } = render(<HomePage />);
    await waitFor(() => {
      expect(screen.queryByText(/^Connected to /i)).not.toBeInTheDocument();
    });
    unmount();

    // 2. 200 -> shows "Connected to Sivakumar Family" + Settings links
    vi.stubGlobal(
      "fetch",
      vi.fn((url: RequestInfo | URL) => {
        if (String(url).includes("/api/status")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ sarvam: false, llm: false, vision: false }),
              { status: 200 }
            )
          );
        }
        if (String(url).includes("/api/elder/me")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                elderName: "Amma",
                language: "ta",
                familyName: "Sivakumar Family",
              }),
              { status: 200 }
            )
          );
        }
        return Promise.resolve(new Response("{}", { status: 404 }));
      })
    );

    render(<HomePage />);
    expect(
      await screen.findByText("Connected to Sivakumar Family")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    expect(
      screen.getByRole("link", { name: "Connect to family" })
    ).toHaveAttribute("href", "/connect");
    expect(
      screen.getByRole("link", { name: "I'm a family member" })
    ).toHaveAttribute("href", "/family");
  });
});
