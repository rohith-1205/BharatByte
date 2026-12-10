/**
 * Regression & lifecycle tests for PairingScreen 2s polling stability under parent re-renders,
 * immediate check on visibilitychange, stopping on success/close, and dashboard auto-refresh.
 */
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import FamilyPage from "@/app/family/page";
import { PairingScreen } from "@/components/family/PairingScreen";
import type { FamilyElderSummary } from "@/lib/familyClient";

const BASE_ELDER: FamilyElderSummary = {
  id: "elder-1",
  displayName: "Amma",
  language: "ta",
  status: "not_paired",
  pairedAt: null,
};

describe("Pairing & dashboard polling stability", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
  });

  it("PairingScreen connects within 2 polls even when parent re-renders every 1s with new callbacks, then stops polling on success", async () => {
    vi.useFakeTimers();

    let isPaired = false;
    let familyPolls = 0;
    const connectedTicks: number[] = [];

    const fetchMock = vi.fn<typeof fetch>((url, init) => {
      const path = String(url);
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
      if (path === "/api/family") {
        familyPolls += 1;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              family: { id: "fam-1", name: "Sivakumar Family" },
              elders: [
                {
                  ...BASE_ELDER,
                  status: isPaired ? "paired" : "not_paired",
                  pairedAt: isPaired ? new Date().toISOString() : null,
                },
              ],
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    // Host component simulating 1-second parent re-renders (new closure & elder copy each tick)
    function ReRenderingHost() {
      const [tick, setTick] = useState(0);
      useEffect(() => {
        const id = setInterval(() => setTick((t) => t + 1), 1000);
        return () => clearInterval(id);
      }, []);

      return (
        <PairingScreen
          elder={{ ...BASE_ELDER }}
          onClose={() => {}}
          onConnected={() => {
            connectedTicks.push(tick);
          }}
        />
      );
    }

    render(<ReRenderingHost />);

    // Wait for POST /api/pair to transition PairingScreen to active phase
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText("river-mango-lamp")).toBeInTheDocument();

    // Re-render at 1s, then flip API to paired before the 2s poll fires
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    isPaired = true;

    // Within 2 polls (<= 4000ms), PairingScreen must detect paired despite 1s parent re-renders
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Amma's phone is connected")).toBeInTheDocument();
    expect(connectedTicks.length).toBe(1);
    expect(familyPolls).toBeLessThanOrEqual(2);

    // Polling stops completely after success
    const pollsAtSuccess = familyPolls;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(familyPolls).toBe(pollsAtSuccess);
  });

  it("PairingScreen checks immediately on visibilitychange and stops polling when closed", async () => {
    vi.useFakeTimers();

    let isPaired = false;
    let visibility: DocumentVisibilityState = "hidden";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });

    let familyPolls = 0;
    const onClose = vi.fn();
    const fetchMock = vi.fn<typeof fetch>((url, init) => {
      const path = String(url);
      if (path === "/api/pair" && init?.method === "POST") {
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
        return Promise.resolve(
          new Response(
            JSON.stringify({
              wordCode: "lotus-bridge-moon",
              qrPayload: "http://localhost:3000/connect?code=lotus-bridge-moon",
              expiresAt,
            }),
            { status: 201 }
          )
        );
      }
      if (path === "/api/family") {
        familyPolls += 1;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              family: { id: "fam-1", name: "Test Family" },
              elders: [
                {
                  ...BASE_ELDER,
                  status: isPaired ? "paired" : "not_paired",
                  pairedAt: isPaired ? new Date().toISOString() : null,
                },
              ],
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const view = render(
      <PairingScreen elder={BASE_ELDER} onClose={onClose} onConnected={vi.fn()} />
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText("lotus-bridge-moon")).toBeInTheDocument();

    // Closing unmounts PairingScreen and stops all future polling
    view.unmount();
    const pollsBeforeWait = familyPolls;
    visibility = "visible";
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(familyPolls).toBe(pollsBeforeWait);

    // Fresh mount while hidden -> returning to visible checks immediately
    visibility = "hidden";
    render(
      <PairingScreen elder={BASE_ELDER} onClose={onClose} onConnected={vi.fn()} />
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    isPaired = true;
    visibility = "visible";
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText("Amma's phone is connected")).toBeInTheDocument();

    // Clicking Close/Done stops everything without throwing
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Dashboard updates parent badge to Connected via 3s polling without opening PairingScreen", async () => {
    vi.useFakeTimers();

    let elderPaired = false;
    const fetchMock = vi.fn<typeof fetch>((url) => {
      const path = String(url);
      if (path === "/api/family") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              family: { id: "fam-1", name: "Sivakumar Family" },
              elders: [
                {
                  ...BASE_ELDER,
                  status: elderPaired ? "paired" : "not_paired",
                  pairedAt: elderPaired ? new Date().toISOString() : null,
                },
              ],
            }),
            { status: 200 }
          )
        );
      }
      if (path === "/api/alerts") {
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<FamilyPage />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole("button", { name: "Parents" }));
    expect(screen.getByText("Waiting for phone")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();

    // Elder pairs on another device; dashboard never opens PairingScreen
    elderPaired = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText(/^Connected$/)).toBeInTheDocument();
    expect(screen.queryByText("Waiting for phone")).toBeNull();
  });
});
