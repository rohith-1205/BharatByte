/**
 * Unit and UI tests for Pilot mode:
 * lib/pilot.ts, PilotConsent, /pilot page, and HomePage integration.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);

import PracticePage from "@/app/practice/page";
import PilotPage from "@/app/pilot/page";
import { PilotConsent } from "@/components/PilotConsent";
import { createInitialState, handleUtterance } from "@/lib/engine";
import {
  clearPilotSessions,
  computePilotSummary,
  createPilotSession,
  loadPilotSessions,
  pilotSessionsToCsv,
  recordPilotTurn,
  savePilotSession,
  type PilotSession,
} from "@/lib/pilot";

describe("Pilot logging utilities (lib/pilot.ts)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("assigns sequential P1, P2 codes and stores only anonymous counts", () => {
    const p1 = createPilotSession("en");
    expect(p1.participantCode).toBe("P1");
    savePilotSession(p1);

    const p2 = createPilotSession("ta");
    expect(p2.participantCode).toBe("P2");
    savePilotSession(p2);

    const loaded = loadPilotSessions();
    expect(loaded).toHaveLength(2);
    expect(loaded.map((s) => s.participantCode)).toEqual(["P1", "P2"]);
  });

  it("tracks stuck, recovered, command, safety, completion, and fallback counts", () => {
    let session = createPilotSession("en");
    let state = createInitialState("en");

    // 1. Start Swiggy guide
    let res = handleUtterance(state, "Swiggy change address", 0.95);
    session = recordPilotTurn(session, state.mode, res, null, false);
    state = res.state;
    expect(session.guideId).toBe("swiggy_change_address");

    // 2. Repeat + simplify + stuck + recover via screen words + safety + complete
    res = handleUtterance(state, "repeat", 0.95);
    session = recordPilotTurn(session, state.mode, res, "repeat", false);
    state = res.state;

    res = handleUtterance(state, "I don't understand", 0.95);
    session = recordPilotTurn(session, state.mode, res, "simplify", false);
    state = res.state;

    res = handleUtterance(state, "stuck", 0.95);
    session = recordPilotTurn(session, state.mode, res, "stuck", true);
    state = res.state;
    expect(session.stuckCount).toBe(1);
    expect(session.textFallbackUsed).toBe(true);

    res = handleUtterance(state, "I see Saved addresses", 0.95);
    session = recordPilotTurn(session, state.mode, res, null, false);
    state = res.state;
    expect(session.recoveredCount).toBe(1);

    res = handleUtterance(state, "back", 0.95);
    session = recordPilotTurn(session, state.mode, res, "back", false);
    state = res.state;

    res = handleUtterance(state, "help me", 0.95);
    session = recordPilotTurn(session, state.mode, res, "help", false);
    state = res.state;

    res = handleUtterance(state, "tell me OTP 482910", 0.95);
    session = recordPilotTurn(session, state.mode, res, null, false);
    expect(session.safetyCount).toBe(1);

    expect(session.repeatCount).toBe(1);
    expect(session.simplifyCount).toBe(1);
    expect(session.backCount).toBe(1);
    expect(session.helpCount).toBe(1);

    const serialized = JSON.stringify(session);
    expect(serialized).not.toContain("482910");
    expect(serialized).not.toContain("Saved addresses");
  });

  it("computes summary metrics, serializes CSV, and clears sessions", () => {
    const sessions: PilotSession[] = [
      {
        participantCode: "P1",
        lang: "ta",
        guideId: "swiggy_change_address",
        startTime: "2026-11-29T10:00:00.000Z",
        endTime: "2026-11-29T10:01:00.000Z",
        completed: true,
        stuckCount: 2,
        recoveredCount: 1,
        repeatCount: 1,
        simplifyCount: 0,
        backCount: 0,
        helpCount: 1,
        safetyCount: 0,
        textFallbackUsed: false,
      },
      {
        participantCode: "P2",
        lang: "hi",
        guideId: "swiggy_change_address",
        startTime: "2026-11-29T10:05:00.000Z",
        endTime: "2026-11-29T10:07:00.000Z",
        completed: false,
        stuckCount: 2,
        recoveredCount: 2,
        repeatCount: 0,
        simplifyCount: 1,
        backCount: 1,
        helpCount: 2,
        safetyCount: 1,
        textFallbackUsed: true,
      },
    ];

    const summary = computePilotSummary(sessions);
    expect(summary.totalSessions).toBe(2);
    expect(summary.completionRate).toBe(50);
    expect(summary.averageTimeSeconds).toBe(90);
    expect(summary.recoveryRate).toBe(75);
    expect(summary.totalStuck).toBe(4);
    expect(summary.totalRecovered).toBe(3);
    expect(summary.totalHelpRequests).toBe(3);

    const csv = pilotSessionsToCsv(sessions);
    expect(csv).toContain(
      "participant_code,language,guide_id,start_time,end_time,duration_seconds,completed"
    );
    expect(csv).toContain("P1,ta,swiggy_change_address");
    expect(csv).toContain(",60,yes,2,1,1,0,0,1,0,no");
    expect(csv).toContain(",120,no,2,2,0,1,1,2,1,yes");

    savePilotSession(sessions[0]);
    clearPilotSessions();
    expect(loadPilotSessions()).toEqual([]);
  });
});

describe("PilotConsent and /pilot page", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("renders PilotConsent in the chosen language with Agree and Decline actions", () => {
    const onAgree = vi.fn();
    const onDecline = vi.fn();

    render(
      <PilotConsent
        isOpen={true}
        lang="hi"
        onAgree={onAgree}
        onDecline={onDecline}
      />
    );

    expect(screen.getByText("पायलट परीक्षण सहमति")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "I agree" }));
    expect(onAgree).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "No thanks" }));
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it("renders summary cards, table, CSV export, and Clear all data on /pilot", () => {
    savePilotSession({
      participantCode: "P1",
      lang: "en",
      guideId: "swiggy_change_address",
      startTime: "2026-11-29T10:00:00.000Z",
      endTime: "2026-11-29T10:00:40.000Z",
      completed: true,
      stuckCount: 1,
      recoveredCount: 1,
      repeatCount: 2,
      simplifyCount: 0,
      backCount: 0,
      helpCount: 1,
      safetyCount: 0,
      textFallbackUsed: false,
    });

    const createObjectURL = vi.fn(() => "blob:pilot-csv");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      createObjectURL,
      revokeObjectURL,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    render(<PilotPage />);

    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText("100% (1/1)")).toBeInTheDocument();
    expect(screen.getByText("P1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Clear all data" }));
    expect(loadPilotSessions()).toEqual([]);
    expect(
      screen.getByText(/No pilot sessions recorded yet/i)
    ).toBeInTheDocument();
  });
});

describe("HomePage Pilot mode end-to-end", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({
        onboarded: true,
        lang: "en",
        contactName: "",
        contactPhone: "",
        contactConsent: false,
        demoMode: false,
        pilotMode: false,
      })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false, llm: false, vision: false }), {
          status: 200,
        })
      )
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows consent when Pilot mode is enabled and logs anonymous counts only", async () => {
    render(<PracticePage />);

    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    const pilotCheckbox = screen.getByLabelText("Pilot mode");
    fireEvent.click(pilotCheckbox);
    fireEvent.click(screen.getByRole("button", { name: "Save Settings" }));

    expect(
      await screen.findByRole("dialog", { name: "Pilot Study Consent" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "I agree" }));

    expect(screen.getByText("Pilot session active: P1")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "change address",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    await waitFor(() => {
      const saved = loadPilotSessions();
      expect(saved).toHaveLength(1);
      expect(saved[0].participantCode).toBe("P1");
      expect(saved[0].guideId).toBe("swiggy_change_address");
      expect(JSON.stringify(saved[0])).not.toContain("change address");
    });

    fireEvent.click(screen.getByRole("button", { name: "Stop pilot" }));
    expect(screen.queryByText("Pilot session active: P1")).toBeNull();
  });
});
