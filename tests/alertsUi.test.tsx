/**
 * UI tests for Elder SafetyCard / FamilyHandoff alert sending + WhatsApp fallback,
 * and Family /family live Alerts polling, vibration, page title, "Got it", visibility pause, and local Call links.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import FamilyPage from "@/app/family/page";
import { FamilyHandoff } from "@/components/FamilyHandoff";
import { SafetyCard } from "@/components/SafetyCard";

const ORIGINAL_TITLE = document.title;

describe("Elder & Family Alerts UI", () => {
  beforeEach(() => {
    localStorage.clear();
    document.title = ORIGINAL_TITLE;
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.title = ORIGINAL_TITLE;
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
  });

  it("SafetyCard paired: 'Tell my family' posts scam alert with reason and shows confirmation", async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(
        new Response(
          JSON.stringify({ id: "a1", createdAt: new Date().toISOString() }),
          { status: 201 }
        )
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    const fallbackSpy = vi.fn();

    render(
      <SafetyCard
        lang="en"
        reason="otp_pin"
        paired
        guideId="swiggy_change_address"
        stepId="step_01"
        onFallbackToHandoff={fallbackSpy}
        onContinue={vi.fn()}
      />
    );

    const btn = screen.getByRole("button", { name: "Tell my family now" });
    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/alerts");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("content-type")).toBe(
      "application/json"
    );
    expect(JSON.parse(String(init?.body))).toEqual({
      kind: "scam",
      reason: "otp_pin",
      guideId: "swiggy_change_address",
      stepId: "step_01",
    });

    expect(screen.getByText("Your family has been told.")).toBeInTheDocument();
    expect(fallbackSpy).not.toHaveBeenCalled();
  });

  it("SafetyCard unpaired: opens WhatsApp FamilyHandoff fallback without calling /api/alerts", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const fallbackSpy = vi.fn();

    render(
      <SafetyCard
        lang="en"
        reason="otp_pin"
        paired={false}
        onFallbackToHandoff={fallbackSpy}
        onContinue={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Tell my family now" }));
    expect(fallbackSpy).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("SafetyCard paired but request fails: falls back to WhatsApp FamilyHandoff", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            error: { code: "bad_request", message: "Server down" },
          }),
          { status: 500 }
        )
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    const fallbackSpy = vi.fn();

    render(
      <SafetyCard
        lang="en"
        reason="money_pressure"
        paired
        onFallbackToHandoff={fallbackSpy}
        onContinue={vi.fn()}
      />
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tell my family now" }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fallbackSpy).toHaveBeenCalledTimes(1);
  });

  it("FamilyHandoff paired: sends help alert and keeps WhatsApp as secondary option", async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(
        new Response(
          JSON.stringify({ id: "a2", createdAt: new Date().toISOString() }),
          { status: 201 }
        )
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <FamilyHandoff
        lang="en"
        appName="Swiggy"
        stepName="saved addresses screen"
        paired
        guideId="swiggy_change_address"
        stepId="step_02"
        contactName="Priya"
        contactPhone="9876543210"
        contactConsent
        onCancel={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    );

    const sendBtn = screen.getByRole("button", { name: "Send to my family" });
    expect(screen.getByText("Also send on WhatsApp")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(sendBtn);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({
      kind: "help",
      guideId: "swiggy_change_address",
      stepId: "step_02",
    });
    expect(screen.getByText("Your family has been told.")).toBeInTheDocument();
  });

  it("/family: 3s poll shows new alert, vibrates, updates title, pauses when hidden, marks seen, and builds local Call link", async () => {
    vi.useFakeTimers();

    const vibrateMock = vi.fn(() => true);
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: vibrateMock,
    });

    let visibility: DocumentVisibilityState = "visible";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });

    const newAlertId = "11111111-1111-4111-8111-111111111111";
    const elderId = "22222222-2222-4222-8222-222222222222";
    let alertsList: Array<Record<string, unknown>> = [];
    let alertPollCount = 0;
    let savedElderPhone: string | null = null;

    const fetchMock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr === "/api/family") {
        return new Response(
          JSON.stringify({
            family: { id: "fam1", name: "Sivakumar Family" },
            elders: [
              {
                id: elderId,
                displayName: "Amma",
                language: "ta",
                status: "paired",
                pairedAt: new Date().toISOString(),
                phone: savedElderPhone,
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (urlStr === "/api/family/contacts") {
        return new Response(JSON.stringify({ contacts: [] }), { status: 200 });
      }
      if (urlStr === `/api/family/elders/${elderId}` && init?.method === "PATCH") {
        const body = JSON.parse(String(init.body)) as { phone: string | null };
        savedElderPhone = body.phone;
        return new Response(
          JSON.stringify({
            id: elderId,
            phone: savedElderPhone,
            phoneConsentAt: savedElderPhone ? new Date().toISOString() : null,
          }),
          { status: 200 }
        );
      }
      if (urlStr === "/api/alerts") {
        alertPollCount += 1;
        return new Response(JSON.stringify(alertsList), { status: 200 });
      }
      if (urlStr === `/api/alerts/${newAlertId}/seen` && init?.method === "POST") {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<FamilyPage />);

    // Initial loadDashboard + initial refreshAlerts(false)
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Sivakumar Family")).toBeInTheDocument();
    expect(alertPollCount).toBe(1);

    // Next 3-second poll returns a new unseen scam alert
    alertsList = [
      {
        id: newAlertId,
        elderName: "Amma",
        kind: "scam",
        reason: "otp_pin",
        summary:
          "Amma was asked for an OTP or PIN. BharatByte warned them not to share it.",
        createdAt: new Date().toISOString(),
        seen: false,
      },
    ];

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(alertPollCount).toBe(2);
    expect(
      screen.getByText(
        "Amma was asked for an OTP or PIN. BharatByte warned them not to share it."
      )
    ).toBeInTheDocument();
    expect(vibrateMock).toHaveBeenCalledWith([200, 100, 200]);
    expect(document.title).toBe("(1) BharatByte Family");

    // Server-backed elder phone with consent enables Call Amma tel: links on card and alert row
    fireEvent.click(screen.getByRole("button", { name: "Parents" }));
    const phoneInput = screen.getByLabelText("Amma's phone number");
    fireEvent.change(phoneInput, { target: { value: "+91 98765 43210" } });
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: /Amma agreed to share their number with the family/i,
      })
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save Amma's phone" }));
      await Promise.resolve();
      await Promise.resolve();
    });
    // Parent card (Parents section)
    expect(screen.getByRole("link", { name: "Call Amma" })).toHaveAttribute(
      "href",
      "tel:+919876543210"
    );
    // Alert row (Overview section)
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    const alertCallLinks = within(
      screen.getByRole("region", { name: "Family alerts" })
    ).getAllByRole("link", { name: "Call Amma" });
    expect(alertCallLinks.length).toBeGreaterThanOrEqual(1);
    for (const link of alertCallLinks) {
      expect(link).toHaveAttribute("href", "tel:+919876543210");
    }

    // Hide page -> polling pauses completely
    visibility = "hidden";
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const pollsWhileHidden = alertPollCount;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000);
    });
    expect(alertPollCount).toBe(pollsWhileHidden);

    // Resume visibility -> polls again
    visibility = "visible";
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(alertPollCount).toBe(pollsWhileHidden + 1);

    // Click "Got it" -> marks seen & removes unread count from page title
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Got it" }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/alerts/${newAlertId}/seen`,
      expect.objectContaining({
        method: "POST",
      })
    );
    expect(document.title).toBe("BharatByte Family");
  });
});
