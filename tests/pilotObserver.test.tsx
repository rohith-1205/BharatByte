/**
 * Tests for the exploratory pilot's observer notes:
 * honest consent text, the observer form saving to localStorage only (no fetch),
 * per-round "X of Y" results with unique participant codes, CSV columns, and clearing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import PilotPage from "@/app/pilot/page";
import { PilotConsent } from "@/components/PilotConsent";
import {
  loadPilotSessions,
  pilotSessionsToCsv,
  savePilotSession,
  type PilotSession,
} from "@/lib/pilot";
import {
  computeResultsByRound,
  formatXofY,
  type ObserverNotes,
} from "@/lib/pilotObserver";

function makeSession(
  code: string,
  completed: boolean,
  observer?: ObserverNotes,
): PilotSession {
  return {
    participantCode: code,
    lang: "ta",
    guideId: "swiggy_change_address",
    startTime: "2026-12-01T10:00:00.000Z",
    endTime: "2026-12-01T10:02:00.000Z",
    completed,
    stuckCount: 1,
    recoveredCount: 1,
    repeatCount: 0,
    simplifyCount: 0,
    backCount: 0,
    helpCount: 0,
    safetyCount: 0,
    textFallbackUsed: false,
    ...(observer ? { observer } : {}),
  };
}

function makeNotes(overrides: Partial<ObserverNotes>): ObserverNotes {
  return {
    participantCode: "P1",
    round: "R1",
    build: "Round 2",
    hints: "0",
    finishedAlone: "yes",
    voiceCommands: 4,
    voiceUnderstoodFirstTry: 3,
    scamWarningUnderstood: "yes",
    screenshotAttempt1: "alone",
    screenshotAttempt2: "alone",
    wouldUseAgain: 5,
    familyInterestRs49: "yes",
    note: "",
    ...overrides,
  };
}

/** Three sessions: P1 + P2 in R1, P1 again (same person) in R2. */
function seedSessions(): PilotSession[] {
  return [
    makeSession("P1", true, makeNotes({ participantCode: "P1", round: "R1" })),
    makeSession(
      "P2",
      false,
      makeNotes({
        participantCode: "P2",
        round: "R1",
        hints: "2+",
        finishedAlone: "no",
        voiceCommands: 5,
        voiceUnderstoodFirstTry: 2,
        scamWarningUnderstood: "not_tested",
        screenshotAttempt1: "not_completed",
        screenshotAttempt2: "with_help",
        wouldUseAgain: 3,
        familyInterestRs49: "not_asked",
      }),
    ),
    makeSession(
      "P3",
      true,
      makeNotes({
        participantCode: "P1",
        round: "R2",
        build: "Finale",
        familyInterestRs49: "maybe",
      }),
    ),
  ];
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("Pilot consent text", () => {
  it("says honestly how voice is handled, and keeps the no-real-money line", () => {
    render(
      <PilotConsent isOpen lang="en" onAgree={vi.fn()} onDecline={vi.fn()} />,
    );
    expect(
      screen.getByText(
        "Your voice is turned into text by a speech service. We don't keep any recording, and we don't write down your name. You can stop at any time.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No real money, OTP or account is ever used."),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/No audio/i);
    expect(document.body.textContent).not.toMatch(/never recorded/i);
  });

  it("is translated into Tamil and Hindi", () => {
    const { unmount } = render(
      <PilotConsent isOpen lang="ta" onAgree={vi.fn()} onDecline={vi.fn()} />,
    );
    expect(document.body.textContent).toContain("பேச்சு சேவை");
    expect(document.body.textContent).toContain("உண்மையான பணம், OTP");
    unmount();
    render(
      <PilotConsent isOpen lang="hi" onAgree={vi.fn()} onDecline={vi.fn()} />,
    );
    expect(document.body.textContent).toContain("स्पीच सेवा");
    expect(document.body.textContent).toContain("असली पैसा, OTP");
  });
});

describe("Observer notes form on /pilot", () => {
  it("saves to localStorage only (no fetch calls) and redacts digits in the note", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    savePilotSession(makeSession("P1", true));

    render(<PilotPage />);
    fireEvent.click(
      screen.getByRole("button", { name: "Add observer notes for P1" }),
    );
    const form = screen.getByRole("dialog", { name: "Observer notes" });

    // Round and build are required before saving.
    const save = within(form).getByRole("button", { name: "Save notes" });
    expect(save).toBeDisabled();
    expect(
      within(form).getByText("No names or personal details"),
    ).toBeInTheDocument();

    fireEvent.click(within(form).getByRole("radio", { name: "Round: R2" }));
    fireEvent.click(within(form).getByRole("radio", { name: "Build: Finale" }));
    fireEvent.click(
      within(form).getByRole("radio", { name: "Hints given: 1" }),
    );
    fireEvent.click(
      within(form).getByRole("radio", { name: "Finished alone: Yes" }),
    );
    for (let i = 0; i < 3; i += 1) {
      fireEvent.click(
        within(form).getByRole("button", { name: "Voice commands: more" }),
      );
    }
    fireEvent.click(
      within(form).getByRole("button", { name: "Understood first try: more" }),
    );
    fireEvent.click(
      within(form).getByRole("button", { name: "Understood first try: more" }),
    );
    fireEvent.click(
      within(form).getByRole("radio", {
        name: "Scam warning understood: Partly",
      }),
    );
    fireEvent.click(
      within(form).getByRole("radio", {
        name: "Screenshot attempt 1 (no coaching): With help",
      }),
    );
    fireEvent.click(
      within(form).getByRole("radio", {
        name: "Screenshot attempt 2 (after one demonstration): Alone",
      }),
    );
    fireEvent.click(
      within(form).getByRole("radio", { name: "Would use again (1-5): 4" }),
    );
    fireEvent.click(
      within(form).getByRole("radio", {
        name: "Family interest at Rs 49 a month: Maybe",
      }),
    );
    fireEvent.change(within(form).getByLabelText("Short note (optional)"), {
      target: { value: "Liked the Tamil voice, called 98765 43210" },
    });

    expect(save).toBeEnabled();
    fireEvent.click(save);

    const saved = loadPilotSessions()[0].observer;
    expect(saved).toMatchObject({
      participantCode: "P1",
      round: "R2",
      build: "Finale",
      hints: "1",
      finishedAlone: "yes",
      voiceCommands: 3,
      voiceUnderstoodFirstTry: 2,
      scamWarningUnderstood: "partly",
      screenshotAttempt1: "with_help",
      screenshotAttempt2: "alone",
      wouldUseAgain: 4,
      familyInterestRs49: "maybe",
    });
    expect(saved?.note).toContain("Liked the Tamil voice, called [REDACTED]");
    expect(saved?.note).not.toMatch(/\d{4}/);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("dialog", { name: "Observer notes" }),
    ).not.toBeInTheDocument();
  });
});

describe("Per-round results", () => {
  it("computes every measure as X of Y, with unique participant codes", () => {
    const { rounds, overall, sessionsWithoutNotes } = computeResultsByRound([
      ...seedSessions(),
      makeSession("P4", false), // no observer notes yet
    ]);
    const [r1, r2] = rounds;

    expect(r1.sessions).toBe(2);
    expect(r1.uniqueParticipants).toBe(2);
    expect(r2.uniqueParticipants).toBe(1);
    expect(overall.uniqueParticipants).toBe(2); // P1 took part in both rounds
    expect(sessionsWithoutNotes).toBe(1);

    expect(formatXofY(r1.taskCompleted)).toBe("1 of 2");
    expect(formatXofY(r1.finishedAlone)).toBe("1 of 2");
    expect(formatXofY(r1.voiceUnderstoodFirstTry)).toBe("5 of 9");
    // "not tested" / "not asked" are left out of Y and counted separately.
    expect(formatXofY(r1.scamWarning.yes)).toBe("1 of 1");
    expect(r1.scamNotTested).toBe(1);
    expect(formatXofY(r1.familyInterest.yes)).toBe("1 of 1");
    expect(r1.familyInterestNotAsked).toBe(1);
    expect(formatXofY(r1.wouldUseAgainHigh)).toBe("1 of 2");
    expect(formatXofY(r2.familyInterest.maybe)).toBe("1 of 1");
  });

  it("/pilot shows X of Y per round, unique codes, the honest label and 'stated interest'", () => {
    for (const s of seedSessions()) savePilotSession(s);
    render(<PilotPage />);

    expect(
      screen.getByText(
        "Exploratory pilot - small sample, not statistically representative",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Unique participant codes: R1 2 · R2 1 · overall 2/),
    ).toBeInTheDocument();

    const r1 = screen.getByRole("region", { name: "Results R1" });
    expect(
      within(r1).getByText("2 sessions · 2 unique participant codes"),
    ).toBeInTheDocument();
    const finished = within(r1).getByText("Finished alone").closest("div")!;
    expect(finished.textContent).toContain("1 of 2");
    expect(
      within(r1).getByText("Rs 49 a month - stated interest: yes"),
    ).toBeInTheDocument();

    const overall = screen.getByRole("region", { name: "Results All rounds" });
    const voice = within(overall)
      .getByText("Voice understood first try")
      .closest("div")!;
    expect(voice.textContent).toContain("8 of 13 commands");

    // The automatic completion card also shows X of Y, not only a percentage.
    expect(screen.getByText("2 of 3 sessions")).toBeInTheDocument();
  });
});

describe("CSV export and clearing", () => {
  it("CSV contains the observer columns and values", () => {
    const csv = pilotSessionsToCsv(seedSessions());
    const [header, firstRow] = csv.split("\n");
    for (const column of [
      "observer_participant_code",
      "round",
      "build",
      "hints_given",
      "finished_alone",
      "voice_commands",
      "voice_understood_first_try",
      "scam_warning_understood",
      "screenshot_attempt_1",
      "screenshot_attempt_2",
      "would_use_again",
      "family_interest_rs49",
      "observer_note",
    ]) {
      expect(header.split(",")).toContain(column);
    }
    expect(firstRow).toContain(
      "P1,R1,Round 2,0,yes,4,3,yes,alone,alone,5,yes,",
    );
  });

  it("Clear all data removes sessions and observer notes", () => {
    for (const s of seedSessions()) savePilotSession(s);
    render(<PilotPage />);
    fireEvent.click(screen.getByRole("button", { name: "Clear all data" }));
    expect(loadPilotSessions()).toEqual([]);
    expect(
      screen.getByText(/No pilot sessions recorded yet/i),
    ).toBeInTheDocument();
  });
});
