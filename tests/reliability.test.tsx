/**
 * Reliability tests: fetchJson timeout + retry rules, the 1.5s "Connecting..."
 * notice, the offline banner, a failed alert offering Try again + WhatsApp,
 * friendly error/not-found pages, early database wake-up, security headers,
 * and the service worker update settings.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import ErrorPage from "@/app/error";
import FamilyPage from "@/app/family/page";
import NotFound from "@/app/not-found";
import { AskFamilyToTeach } from "@/components/AskFamilyToTeach";
import { FamilyHandoff } from "@/components/FamilyHandoff";
import { OfflineBanner } from "@/components/OfflineBanner";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import { canRetry, fetchJson, NetError } from "@/lib/net";
import nextConfig, { SECURITY_HEADERS } from "@/next.config";

/** A fetch that never answers until its AbortSignal fires (simulates a hung network). */
function hangingFetch() {
  return vi.fn(
    (_url: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      }),
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("fetchJson (lib/net.ts)", () => {
  it("times out after 8 seconds and retries a GET once after 1 second", async () => {
    vi.useFakeTimers();
    const fetchMock = hangingFetch();
    vi.stubGlobal("fetch", fetchMock);

    const pending = fetchJson("/api/family");
    const outcome = pending.catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(7999);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1); // 8s -> first attempt times out
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).toHaveBeenCalledTimes(1); // still waiting 1s before retry
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchMock).toHaveBeenCalledTimes(2); // the single retry

    await vi.advanceTimersByTimeAsync(8000);
    const error = await outcome;
    expect(error).toBeInstanceOf(NetError);
    expect((error as NetError).kind).toBe("timeout");
    expect(fetchMock).toHaveBeenCalledTimes(2); // never a third try
  });

  it("returns a successful retry, and parses the JSON body", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const pending = fetchJson("/api/elder/me");
    await vi.advanceTimersByTimeAsync(1000);
    const result = await pending;
    expect(result.response.status).toBe(200);
    expect(result.body).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("never retries POST/DELETE, except POST /api/alerts", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      fetchJson("/api/guides", { method: "POST", body: "{}" }),
    ).rejects.toMatchObject({ kind: "network" });
    await expect(
      fetchJson("/api/family/elders/1", { method: "DELETE" }),
    ).rejects.toMatchObject({ kind: "network" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockClear();
    const alertPost = fetchJson("/api/alerts", { method: "POST", body: "{}" });
    const outcome = alertPost.catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await outcome).toBeInstanceOf(NetError);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    expect(canRetry("/api/family")).toBe(true);
    expect(canRetry("/api/alerts", "POST")).toBe(true);
    expect(canRetry("/api/pair/claim", "POST")).toBe(false);
    expect(canRetry("/api/guides/1", "DELETE")).toBe(false);
  });

  it("returns an HTTP error as-is without retrying", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: "x" }), { status: 500 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchJson("/api/family");
    expect(result.response.status).toBe(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("Slow action notice", () => {
  it("appears only after 1.5 seconds and hides when the action finishes", () => {
    vi.useFakeTimers();
    const { rerender } = render(<SlowActionNotice busy lang="ta" />);

    act(() => {
      vi.advanceTimersByTime(1499);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole("status").textContent).toContain(
      "இணைக்கிறேன்... இதற்குச் சில விநாடிகள் ஆகலாம்",
    );

    rerender(<SlowActionNotice busy={false} lang="ta" />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows 'Connecting...' on the family page while the dashboard is slow to load", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((url: RequestInfo | URL) =>
      String(url) === "/api/family"
        ? new Promise<Response>(() => {}) // a sleeping database
        : Promise.resolve(new Response("{}", { status: 200 })),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<FamilyPage />);
    // The database is woken early, in the background.
    expect(
      fetchMock.mock.calls.some(([u]) => String(u) === "/api/health"),
    ).toBe(true);

    expect(
      screen.queryByText("Connecting... this can take a few seconds"),
    ).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(
      screen.getByText("Connecting... this can take a few seconds"),
    ).toBeInTheDocument();
  });
});

describe("Offline banner", () => {
  it("appears when the browser goes offline and disappears when it comes back", () => {
    let online = true;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
    render(<OfflineBanner lang="en" />);
    const text =
      "You're offline. Your guides still work; family features need internet.";
    expect(screen.queryByText(text)).not.toBeInTheDocument();

    act(() => {
      online = false;
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByText(text)).toBeInTheDocument();

    act(() => {
      online = true;
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByText(text)).not.toBeInTheDocument();
  });

  it("uses the elder's saved language", () => {
    localStorage.setItem("bharatbyte_prefs_v1", JSON.stringify({ lang: "hi" }));
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<OfflineBanner />);
    expect(screen.getByRole("status").textContent).toContain("आप ऑफ़लाइन हैं।");
  });
});

describe("Failed alerts offer Try again and WhatsApp", () => {
  it("FamilyHandoff: when the family can't be reached, shows Try again + Send on WhatsApp", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <FamilyHandoff
        lang="en"
        appName="Swiggy"
        stepName="Address"
        paired
        guideId="swiggy_change_address"
        stepId="step_01"
        contactName="Priya"
        contactPhone="+91 98765 43210"
        contactConsent
        onCancel={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Send to my family" }));
    await screen.findByText(
      "Couldn't reach your family.",
      {},
      { timeout: 3000 },
    );
    // POST /api/alerts may retry once (server ignores duplicates within 60s).
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const whatsapp = screen.getByRole("link", { name: "Send on WhatsApp" });
    expect(whatsapp.getAttribute("href")).toMatch(
      /^https:\/\/wa\.me\/919876543210\?text=/,
    );

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ id: "a1", createdAt: new Date().toISOString() }),
        {
          status: 201,
        },
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Your family has been told.");
    expect(
      screen.queryByText("Couldn't reach your family."),
    ).not.toBeInTheDocument();
  });

  it("Ask my family to teach me: a failed send shows Try again + WhatsApp", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    render(<AskFamilyToTeach lang="en" requestText="book train ticket" />);

    fireEvent.click(
      screen.getByRole("button", { name: "Ask my family to teach me" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText(
      "Couldn't reach your family.",
      {},
      { timeout: 3000 },
    );
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
    expect(
      screen
        .getByRole("link", { name: "Send on WhatsApp" })
        .getAttribute("href"),
    ).toContain(encodeURIComponent("book train ticket"));
  });
});

describe("Friendly error pages", () => {
  it("error.tsx shows the friendly message and logs only the error message", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("boom: secret stack");
    render(<ErrorPage error={error} reset={vi.fn()} />);

    expect(
      screen.getByText("Something went wrong. Let's go back."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Back to home" }),
    ).toBeInTheDocument();
    expect(consoleSpy).toHaveBeenCalledWith(
      "BharatByte page error:",
      "boom: secret stack",
    );
  });

  it("error.tsx speaks the elder's language", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    localStorage.setItem("bharatbyte_prefs_v1", JSON.stringify({ lang: "ta" }));
    render(<ErrorPage error={new Error("x")} reset={vi.fn()} />);
    expect(
      screen.getByText("ஏதோ தவறு நடந்துவிட்டது. திரும்பிச் செல்வோம்."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "முகப்புக்குத் திரும்பு" }),
    ).toBeInTheDocument();
  });

  it("not-found shows a calm message with Back to home", () => {
    render(<NotFound />);
    expect(
      screen.getByText("We couldn't find that page. Let's go back."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Back to home" }),
    ).toBeInTheDocument();
  });
});

describe("Security headers and app updates", () => {
  it("next.config.ts sends the security headers on every route, without a CSP", async () => {
    const expected = {
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "microphone=(self), camera=(), geolocation=()",
    };
    expect(
      Object.fromEntries(SECURITY_HEADERS.map((h) => [h.key, h.value])),
    ).toEqual(expected);

    const routes = await nextConfig.headers!();
    const allRoutes = routes.find((r) => r.source === "/:path*");
    expect(allRoutes?.headers).toEqual(SECURITY_HEADERS);
    expect(JSON.stringify(routes)).not.toContain("Content-Security-Policy");
  });

  it("the service worker uses skipWaiting and clientsClaim", () => {
    const sw = fs.readFileSync(path.join(process.cwd(), "app/sw.ts"), "utf8");
    expect(sw).toMatch(/skipWaiting:\s*true/);
    expect(sw).toMatch(/clientsClaim:\s*true/);
  });
});
