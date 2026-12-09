/**
 * Observer notes for the exploratory pilot, recorded by the observer on the phone
 * after each session. Stored ONLY in localStorage with the anonymous session
 * (no names, no free-text personal details; the short note is digit-redacted).
 * Also builds honest per-round results as "X of Y" counts (never only percentages).
 */
import { redact } from "@/lib/redact";
import type { PilotSession } from "@/lib/pilot";

// --- Answer choices (kept as small fixed lists so they are easy to count) ---

export const ROUND_OPTIONS = ["R1", "R2"] as const;
export const BUILD_OPTIONS = ["Round 2", "Finale"] as const;
export const HINT_OPTIONS = ["0", "1", "2+"] as const;
export const YES_NO_OPTIONS = ["yes", "no"] as const;
export const SCAM_OPTIONS = ["yes", "partly", "no", "not_tested"] as const;
export const SCREENSHOT_OPTIONS = [
  "alone",
  "with_help",
  "not_completed",
  "not_tested",
] as const;
export const RATING_OPTIONS = [1, 2, 3, 4, 5] as const;
export const INTEREST_OPTIONS = ["yes", "maybe", "no", "not_asked"] as const;

export type PilotRound = (typeof ROUND_OPTIONS)[number];
export type PilotBuild = (typeof BUILD_OPTIONS)[number];
export type HintCount = (typeof HINT_OPTIONS)[number];
export type YesNo = (typeof YES_NO_OPTIONS)[number];
export type ScamUnderstood = (typeof SCAM_OPTIONS)[number];
export type ScreenshotResult = (typeof SCREENSHOT_OPTIONS)[number];
export type Rating = (typeof RATING_OPTIONS)[number];
export type FamilyInterest = (typeof INTEREST_OPTIONS)[number];

/** Friendly labels for the stored values. */
export const OPTION_LABELS: Record<string, string> = {
  yes: "Yes",
  no: "No",
  partly: "Partly",
  maybe: "Maybe",
  not_tested: "Not tested",
  not_asked: "Not asked",
  alone: "Alone",
  with_help: "With help",
  not_completed: "Not completed",
};

/** Longest observer note we keep. */
export const NOTE_MAX_LENGTH = 200;

/** Participant codes look like P1, P12... (never a name). */
export const PARTICIPANT_CODE_PATTERN = /^P\d{1,3}$/;

export interface ObserverNotes {
  /** Anonymous code (e.g. P3). The same person keeps the same code across rounds. */
  participantCode: string;
  round: PilotRound;
  build: PilotBuild;
  hints: HintCount | null;
  finishedAlone: YesNo | null;
  /** Voice commands the participant gave, and how many were understood first try. */
  voiceCommands: number;
  voiceUnderstoodFirstTry: number;
  scamWarningUnderstood: ScamUnderstood | null;
  /** Attempt 1 without coaching; attempt 2 after one demonstration. */
  screenshotAttempt1: ScreenshotResult | null;
  screenshotAttempt2: ScreenshotResult | null;
  wouldUseAgain: Rating | null;
  familyInterestRs49: FamilyInterest | null;
  note: string;
}

/** Empty notes for a session (round/build must be chosen before saving). */
export function emptyObserverNotes(
  participantCode: string,
): Omit<ObserverNotes, "round" | "build"> & {
  round: PilotRound | null;
  build: PilotBuild | null;
} {
  return {
    participantCode,
    round: null,
    build: null,
    hints: null,
    finishedAlone: null,
    voiceCommands: 0,
    voiceUnderstoodFirstTry: 0,
    scamWarningUnderstood: null,
    screenshotAttempt1: null,
    screenshotAttempt2: null,
    wouldUseAgain: null,
    familyInterestRs49: null,
    note: "",
  };
}

/** Makes notes safe to store: valid code, sane counts, short digit-redacted note. */
export function sanitizeObserverNotes(notes: ObserverNotes): ObserverNotes {
  const code = notes.participantCode.trim().toUpperCase();
  const commands = Math.max(0, Math.min(99, Math.round(notes.voiceCommands)));
  const understood = Math.max(
    0,
    Math.min(commands, Math.round(notes.voiceUnderstoodFirstTry)),
  );
  return {
    ...notes,
    participantCode: PARTICIPANT_CODE_PATTERN.test(code) ? code : "P0",
    voiceCommands: commands,
    voiceUnderstoodFirstTry: understood,
    note: redact(notes.note)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, NOTE_MAX_LENGTH),
  };
}

// ---------------------------------------------------------------------------
// Honest per-round results: every measure is "X of Y".
// ---------------------------------------------------------------------------

/** One measure: `count` out of `total` (total = sessions where it was recorded). */
export interface XofY {
  count: number;
  total: number;
}

export interface RoundResults {
  /** "R1", "R2", or "All rounds". */
  label: string;
  sessions: number;
  uniqueParticipants: number;
  taskCompleted: XofY;
  finishedAlone: XofY;
  hints: Record<HintCount, XofY>;
  voiceUnderstoodFirstTry: XofY;
  scamWarning: Record<"yes" | "partly" | "no", XofY>;
  scamNotTested: number;
  screenshotAttempt1: Record<"alone" | "with_help" | "not_completed", XofY>;
  screenshotAttempt2: Record<"alone" | "with_help" | "not_completed", XofY>;
  screenshotNotTested: { attempt1: number; attempt2: number };
  wouldUseAgainHigh: XofY;
  wouldUseAgainRatings: Record<Rating, number>;
  familyInterest: Record<"yes" | "maybe" | "no", XofY>;
  familyInterestNotAsked: number;
}

/** Counts how many values equal `wanted`, out of all non-null, non-excluded values. */
function countOf<T>(
  values: Array<T | null>,
  wanted: T,
  exclude: T[] = [],
): XofY {
  const answered = values.filter(
    (v): v is T => v !== null && !exclude.includes(v),
  );
  return {
    count: answered.filter((v) => v === wanted).length,
    total: answered.length,
  };
}

/** Builds the results for one group of sessions (all with observer notes). */
export function computeRoundResults(
  label: string,
  sessions: PilotSession[],
): RoundResults {
  const notes = sessions
    .map((s) => s.observer)
    .filter((n): n is ObserverNotes => Boolean(n));

  const codes = new Set(
    sessions.map((s) => s.observer?.participantCode ?? s.participantCode),
  );

  const hintsList = notes.map((n) => n.hints);
  const scamList = notes.map((n) => n.scamWarningUnderstood);
  const shot1 = notes.map((n) => n.screenshotAttempt1);
  const shot2 = notes.map((n) => n.screenshotAttempt2);
  const interest = notes.map((n) => n.familyInterestRs49);
  const ratings = notes
    .map((n) => n.wouldUseAgain)
    .filter((r): r is Rating => r !== null);

  const shotCounts = (list: Array<ScreenshotResult | null>) => ({
    alone: countOf(list, "alone", ["not_tested"]),
    with_help: countOf(list, "with_help", ["not_tested"]),
    not_completed: countOf(list, "not_completed", ["not_tested"]),
  });

  const ratingCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<
    Rating,
    number
  >;
  for (const r of ratings) ratingCounts[r] += 1;

  return {
    label,
    sessions: sessions.length,
    uniqueParticipants: codes.size,
    taskCompleted: {
      count: sessions.filter((s) => s.completed).length,
      total: sessions.length,
    },
    finishedAlone: countOf(
      notes.map((n) => n.finishedAlone),
      "yes",
    ),
    hints: {
      "0": countOf(hintsList, "0"),
      "1": countOf(hintsList, "1"),
      "2+": countOf(hintsList, "2+"),
    },
    voiceUnderstoodFirstTry: {
      count: notes.reduce((sum, n) => sum + n.voiceUnderstoodFirstTry, 0),
      total: notes.reduce((sum, n) => sum + n.voiceCommands, 0),
    },
    scamWarning: {
      yes: countOf(scamList, "yes", ["not_tested"]),
      partly: countOf(scamList, "partly", ["not_tested"]),
      no: countOf(scamList, "no", ["not_tested"]),
    },
    scamNotTested: scamList.filter((v) => v === "not_tested").length,
    screenshotAttempt1: shotCounts(shot1),
    screenshotAttempt2: shotCounts(shot2),
    screenshotNotTested: {
      attempt1: shot1.filter((v) => v === "not_tested").length,
      attempt2: shot2.filter((v) => v === "not_tested").length,
    },
    wouldUseAgainHigh: {
      count: ratings.filter((r) => r >= 4).length,
      total: ratings.length,
    },
    wouldUseAgainRatings: ratingCounts,
    familyInterest: {
      yes: countOf(interest, "yes", ["not_asked"]),
      maybe: countOf(interest, "maybe", ["not_asked"]),
      no: countOf(interest, "no", ["not_asked"]),
    },
    familyInterestNotAsked: interest.filter((v) => v === "not_asked").length,
  };
}

/**
 * Results for R1, R2 and all rounds together. Only sessions with observer
 * notes are counted (a round is only known once the observer records it).
 */
export function computeResultsByRound(sessions: PilotSession[]): {
  rounds: RoundResults[];
  overall: RoundResults;
  sessionsWithoutNotes: number;
} {
  const noted = sessions.filter((s) => s.observer);
  return {
    rounds: ROUND_OPTIONS.map((round) =>
      computeRoundResults(
        round,
        noted.filter((s) => s.observer?.round === round),
      ),
    ),
    overall: computeRoundResults("All rounds", noted),
    sessionsWithoutNotes: sessions.length - noted.length,
  };
}

/** Formats a measure as "X of Y" — never only a percentage. */
export function formatXofY(value: XofY): string {
  return `${value.count} of ${value.total}`;
}
