/**
 * Anonymous Pilot test session logger and summary calculator.
 * Stores ONLY participant codes (P1, P2...), language, guide_id, timestamps,
 * completion boolean, and event counts in localStorage wrapped in try/catch.
 * Observer notes (lib/pilotObserver.ts) are saved on the same session record.
 * Never stores transcripts, audio, or personal details.
 */
import type { Command } from "@/lib/commands";
import type { EngineMode, EngineResult } from "@/lib/engine";
import type { ObserverNotes } from "@/lib/pilotObserver";
import type { Lang } from "@/lib/types";

const PILOT_STORAGE_KEY = "bharatbyte_pilot_sessions_v1";

export interface PilotSession {
  participantCode: string;
  lang: Lang;
  guideId: string | null;
  startTime: string;
  endTime: string;
  completed: boolean;
  stuckCount: number;
  recoveredCount: number;
  repeatCount: number;
  simplifyCount: number;
  backCount: number;
  helpCount: number;
  safetyCount: number;
  textFallbackUsed: boolean;
  /** Filled in by the observer after the session (optional). */
  observer?: ObserverNotes;
}

export interface PilotSummary {
  totalSessions: number;
  completionRate: number;
  averageTimeSeconds: number;
  recoveryRate: number;
  totalStuck: number;
  totalRecovered: number;
  totalHelpRequests: number;
}

/**
 * Loads all saved Pilot sessions safely from localStorage inside try/catch.
 */
export function loadPilotSessions(): PilotSession[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(PILOT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PilotSession[]) : [];
  } catch {
    return [];
  }
}

/**
 * Saves or updates a Pilot session by participantCode inside try/catch.
 */
export function savePilotSession(session: PilotSession): void {
  if (typeof window === "undefined") return;

  try {
    const existing = loadPilotSessions();
    const idx = existing.findIndex(
      (s) => s.participantCode === session.participantCode
    );
    if (idx >= 0) {
      existing[idx] = session;
    } else {
      existing.push(session);
    }
    window.localStorage.setItem(PILOT_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage quota or private browsing errors cleanly.
  }
}

/**
 * Clears all stored Pilot sessions from localStorage inside try/catch.
 */
export function clearPilotSessions(): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(PILOT_STORAGE_KEY);
  } catch {
    // Ignore storage errors cleanly.
  }
}

/**
 * Creates a fresh anonymous PilotSession with the next P1, P2... code.
 */
export function createPilotSession(lang: Lang): PilotSession {
  const existing = loadPilotSessions();
  const nextNum = existing.length + 1;
  const now = new Date().toISOString();

  return {
    participantCode: `P${nextNum}`,
    lang,
    guideId: null,
    startTime: now,
    endTime: now,
    completed: false,
    stuckCount: 0,
    recoveredCount: 0,
    repeatCount: 0,
    simplifyCount: 0,
    backCount: 0,
    helpCount: 0,
    safetyCount: 0,
    textFallbackUsed: false,
  };
}

/**
 * Computes duration in whole seconds for one Pilot session.
 */
export function getSessionDurationSeconds(session: PilotSession): number {
  const start = Date.parse(session.startTime);
  const end = Date.parse(session.endTime);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
    return 0;
  }
  return Math.round((end - start) / 1000);
}

/**
 * Computes aggregate metrics across all stored Pilot sessions.
 */
export function computePilotSummary(sessions: PilotSession[]): PilotSummary {
  const totalSessions = sessions.length;
  if (totalSessions === 0) {
    return {
      totalSessions: 0,
      completionRate: 0,
      averageTimeSeconds: 0,
      recoveryRate: 0,
      totalStuck: 0,
      totalRecovered: 0,
      totalHelpRequests: 0,
    };
  }

  let completedCount = 0;
  let totalDuration = 0;
  let totalStuck = 0;
  let totalRecovered = 0;
  let totalHelpRequests = 0;

  for (const s of sessions) {
    if (s.completed) completedCount += 1;
    totalDuration += getSessionDurationSeconds(s);
    totalStuck += s.stuckCount;
    totalRecovered += s.recoveredCount;
    totalHelpRequests += s.helpCount;
  }

  return {
    totalSessions,
    completionRate: Math.round((completedCount / totalSessions) * 100),
    averageTimeSeconds: Math.round(totalDuration / totalSessions),
    recoveryRate:
      totalStuck > 0 ? Math.round((totalRecovered / totalStuck) * 100) : 0,
    totalStuck,
    totalRecovered,
    totalHelpRequests,
  };
}

function escapeCsvCell(value: string | number | boolean | null): string {
  const str = value === null ? "" : String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Serializes Pilot sessions into a CSV string (no transcripts, audio, or names).
 */
export function pilotSessionsToCsv(sessions: PilotSession[]): string {
  const header = [
    "participant_code",
    "language",
    "guide_id",
    "start_time",
    "end_time",
    "duration_seconds",
    "completed",
    "stuck",
    "recovered",
    "repeat",
    "simplify",
    "back",
    "help",
    "safety_warnings",
    "text_fallback_used",
    // Observer notes (empty when the observer skipped the form)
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
  ].join(",");

  const rows = sessions.map((s) =>
    [
      s.participantCode,
      s.lang,
      s.guideId,
      s.startTime,
      s.endTime,
      getSessionDurationSeconds(s),
      s.completed ? "yes" : "no",
      s.stuckCount,
      s.recoveredCount,
      s.repeatCount,
      s.simplifyCount,
      s.backCount,
      s.helpCount,
      s.safetyCount,
      s.textFallbackUsed ? "yes" : "no",
      s.observer?.participantCode ?? null,
      s.observer?.round ?? null,
      s.observer?.build ?? null,
      s.observer?.hints ?? null,
      s.observer?.finishedAlone ?? null,
      s.observer ? s.observer.voiceCommands : null,
      s.observer ? s.observer.voiceUnderstoodFirstTry : null,
      s.observer?.scamWarningUnderstood ?? null,
      s.observer?.screenshotAttempt1 ?? null,
      s.observer?.screenshotAttempt2 ?? null,
      s.observer?.wouldUseAgain ?? null,
      s.observer?.familyInterestRs49 ?? null,
      s.observer?.note ?? null,
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return [header, ...rows].join("\n");
}

/**
 * Updates anonymous Pilot session counters after one conversation turn.
 * Never records transcripts, audio, or personal details.
 */
export function recordPilotTurn(
  session: PilotSession,
  prevMode: EngineMode,
  result: EngineResult,
  command: Command | null,
  usedTextFallback: boolean
): PilotSession {
  const isSafety =
    result.state.mode === "safety" || result.reply.kind === "safety";
  const enteredStuck =
    command === "stuck" ||
    (prevMode !== "awaiting_screen" && result.state.mode === "awaiting_screen");
  const recovered =
    prevMode === "awaiting_screen" && result.state.mode === "guiding";
  const triggeredHelp =
    command === "help" ||
    (prevMode !== "handoff" && result.state.mode === "handoff");

  return {
    ...session,
    lang: result.state.lang,
    guideId: result.state.guideId ?? session.guideId,
    endTime: new Date().toISOString(),
    completed: session.completed || result.state.mode === "done",
    stuckCount: session.stuckCount + (enteredStuck ? 1 : 0),
    recoveredCount: session.recoveredCount + (recovered ? 1 : 0),
    repeatCount: session.repeatCount + (command === "repeat" ? 1 : 0),
    simplifyCount: session.simplifyCount + (command === "simplify" ? 1 : 0),
    backCount: session.backCount + (command === "back" ? 1 : 0),
    helpCount: session.helpCount + (triggeredHelp ? 1 : 0),
    safetyCount: session.safetyCount + (isSafety ? 1 : 0),
    textFallbackUsed:
      session.textFallbackUsed || usedTextFallback || result.showTextFallback,
  };
}
