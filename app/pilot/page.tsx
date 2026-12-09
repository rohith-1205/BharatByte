/**
 * Pilot Evaluation Summary Page (/pilot).
 * Labelled honestly as an exploratory, small-sample pilot. Shows automated counts
 * (completion, time, recovery = recovered / stuck, help requests), then the
 * observer's measures per round (R1, R2, all) as "X of Y" with unique participant
 * codes, a session table with "Add notes", "Export CSV", and "Clear all data".
 * Everything stays in this browser's localStorage.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ClipboardCheck,
  Download,
  FlaskConical,
  Trash2,
} from "lucide-react";
import { ObserverNotesForm } from "@/components/ObserverNotesForm";
import {
  clearPilotSessions,
  computePilotSummary,
  getSessionDurationSeconds,
  loadPilotSessions,
  pilotSessionsToCsv,
  savePilotSession,
  type PilotSession,
} from "@/lib/pilot";
import {
  computeResultsByRound,
  formatXofY,
  RATING_OPTIONS,
  type RoundResults,
  type XofY,
} from "@/lib/pilotObserver";

/** One "label ... X of Y" line in a round card. */
function MeasureLine({
  label,
  value,
  unit = "",
}: {
  label: string;
  value: XofY;
  unit?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-cream py-1.5 last:border-b-0">
      <dt className="text-[18px] font-semibold text-[#1A1F36]">{label}</dt>
      <dd className="shrink-0 text-[18px] font-extrabold text-indigo">
        {formatXofY(value)}
        {unit ? ` ${unit}` : ""}
      </dd>
    </div>
  );
}

/** A plain count line (e.g. "Not tested: 2"). */
function CountLine({ label, count }: { label: string; count: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-[18px] text-[#475569]">
      <dt>{label}</dt>
      <dd className="font-bold">{count}</dd>
    </div>
  );
}

/** All observer measures for one round, every one shown as "X of Y". */
function RoundCard({
  results,
  accent,
}: {
  results: RoundResults;
  accent: string;
}) {
  return (
    <section
      aria-label={`Results ${results.label}`}
      className="space-y-3 rounded-3xl border-2 border-indigo/15 bg-white p-5 shadow-sm"
    >
      <div
        className={`rounded-2xl bg-gradient-to-r ${accent} px-4 py-3 text-white`}
      >
        <h3 className="text-[22px] font-extrabold">{results.label}</h3>
        <p className="text-[18px] font-semibold">
          {results.sessions} sessions · {results.uniqueParticipants} unique
          participant codes
        </p>
      </div>

      <dl>
        <MeasureLine
          label="Task completed (automatic)"
          value={results.taskCompleted}
        />
        <MeasureLine label="Finished alone" value={results.finishedAlone} />
        <MeasureLine label="Hints given: 0" value={results.hints["0"]} />
        <MeasureLine label="Hints given: 1" value={results.hints["1"]} />
        <MeasureLine label="Hints given: 2+" value={results.hints["2+"]} />
        <MeasureLine
          label="Voice understood first try"
          value={results.voiceUnderstoodFirstTry}
          unit="commands"
        />
        <MeasureLine
          label="Scam warning understood: yes"
          value={results.scamWarning.yes}
        />
        <MeasureLine
          label="Scam warning understood: partly"
          value={results.scamWarning.partly}
        />
        <MeasureLine
          label="Scam warning understood: no"
          value={results.scamWarning.no}
        />
        <CountLine
          label="Scam warning not tested"
          count={results.scamNotTested}
        />
        <MeasureLine
          label="Screenshot attempt 1: alone"
          value={results.screenshotAttempt1.alone}
        />
        <MeasureLine
          label="Screenshot attempt 1: with help"
          value={results.screenshotAttempt1.with_help}
        />
        <MeasureLine
          label="Screenshot attempt 1: not completed"
          value={results.screenshotAttempt1.not_completed}
        />
        <CountLine
          label="Screenshot attempt 1 not tested"
          count={results.screenshotNotTested.attempt1}
        />
        <MeasureLine
          label="Screenshot attempt 2: alone"
          value={results.screenshotAttempt2.alone}
        />
        <MeasureLine
          label="Screenshot attempt 2: with help"
          value={results.screenshotAttempt2.with_help}
        />
        <MeasureLine
          label="Screenshot attempt 2: not completed"
          value={results.screenshotAttempt2.not_completed}
        />
        <CountLine
          label="Screenshot attempt 2 not tested"
          count={results.screenshotNotTested.attempt2}
        />
        <MeasureLine
          label="Would use again (rated 4 or 5)"
          value={results.wouldUseAgainHigh}
        />
        <div className="flex items-baseline justify-between gap-3 py-1 text-[18px] text-[#475569]">
          <dt>How many gave 1 / 2 / 3 / 4 / 5</dt>
          <dd className="font-bold">
            {RATING_OPTIONS.map((r) => results.wouldUseAgainRatings[r]).join(
              " / ",
            )}
          </dd>
        </div>
        <MeasureLine
          label="Rs 49 a month - stated interest: yes"
          value={results.familyInterest.yes}
        />
        <MeasureLine
          label="Rs 49 a month - stated interest: maybe"
          value={results.familyInterest.maybe}
        />
        <MeasureLine
          label="Rs 49 a month - stated interest: no"
          value={results.familyInterest.no}
        />
        <CountLine
          label="Rs 49 not asked"
          count={results.familyInterestNotAsked}
        />
      </dl>
    </section>
  );
}

export default function PilotPage() {
  const [sessions, setSessions] = useState<PilotSession[]>([]);
  const [notesFor, setNotesFor] = useState<PilotSession | null>(null);

  useEffect(() => {
    setSessions(loadPilotSessions());
  }, []);

  const summary = computePilotSummary(sessions);
  const byRound = computeResultsByRound(sessions);
  const completedCount = sessions.filter((s) => s.completed).length;

  function handleExportCsv() {
    const csv = pilotSessionsToCsv(sessions);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "bharatbyte-pilot-sessions.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handleClearAll() {
    clearPilotSessions();
    setSessions([]);
  }

  return (
    <div className="min-h-screen bg-cream px-4 py-8 text-[#1A1F36]">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-extrabold text-indigo">
              BharatByte Pilot Results
            </h1>
            <p className="text-[18px] font-medium text-[#1A1F36]/80">
              Anonymous session counts stored locally in this browser only. No
              audio, transcripts, or names.
            </p>
          </div>

          <Link
            href="/"
            className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo bg-white px-5 py-3 text-[18px] font-bold text-indigo"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>Back to BharatByte</span>
          </Link>
        </header>

        {/* Honest label: this is not a statistical study */}
        <p
          role="note"
          className="flex items-center gap-3 rounded-2xl border-2 border-saffron bg-gradient-to-r from-[#FFF1DC] to-white px-5 py-4 text-[20px] font-extrabold text-[#7A3E00]"
        >
          <FlaskConical
            className="h-7 w-7 shrink-0 text-saffron"
            aria-hidden="true"
          />
          <span>
            Exploratory pilot - small sample, not statistically representative
          </span>
        </p>

        {/* Summary metric cards (automatic counts) */}
        <section
          aria-label="Pilot summary metrics"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="rounded-3xl border-2 border-indigo/20 bg-white p-5 shadow-sm">
            <p className="text-[18px] font-bold text-[#1A1F36]/75">
              Completion rate
            </p>
            <p className="mt-1 text-[28px] font-extrabold text-indigo">
              {summary.completionRate}%
            </p>
            <p className="text-[18px] font-bold text-[#475569]">
              {completedCount} of {sessions.length} sessions
            </p>
          </div>

          <div className="rounded-3xl border-2 border-indigo/20 bg-white p-5 shadow-sm">
            <p className="text-[18px] font-bold text-[#1A1F36]/75">
              Average time
            </p>
            <p className="mt-1 text-[28px] font-extrabold text-indigo">
              {summary.averageTimeSeconds}s
            </p>
            <p className="text-[18px] font-bold text-[#475569]">
              across {sessions.length} sessions
            </p>
          </div>

          <div className="rounded-3xl border-2 border-indigo/20 bg-white p-5 shadow-sm">
            <p className="text-[18px] font-bold text-[#1A1F36]/75">
              Recovery rate
            </p>
            <p className="mt-1 text-[28px] font-extrabold text-[#0A6E62]">
              {summary.recoveryRate}% ({summary.totalRecovered}/
              {summary.totalStuck})
            </p>
          </div>

          <div className="rounded-3xl border-2 border-indigo/20 bg-white p-5 shadow-sm">
            <p className="text-[18px] font-bold text-[#1A1F36]/75">
              Help requests
            </p>
            <p className="mt-1 text-[28px] font-extrabold text-indigo">
              {summary.totalHelpRequests}
            </p>
          </div>
        </section>

        {/* Observer measures per round, every one as "X of Y" */}
        <section aria-label="Observer results by round" className="space-y-3">
          <h2 className="text-[24px] font-extrabold text-indigo">
            Observer results by round
          </h2>
          <p className="text-[18px] font-medium text-[#1A1F36]/80">
            Unique participant codes: R1 {byRound.rounds[0].uniqueParticipants}{" "}
            · R2 {byRound.rounds[1].uniqueParticipants} · overall{" "}
            {byRound.overall.uniqueParticipants}. Sessions without observer
            notes: {byRound.sessionsWithoutNotes}.
          </p>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <RoundCard
              results={byRound.rounds[0]}
              accent="from-indigo to-[#5B3FA8]"
            />
            <RoundCard
              results={byRound.rounds[1]}
              accent="from-[#0A6E62] to-teal"
            />
            <RoundCard
              results={byRound.overall}
              accent="from-[#B45309] to-saffron"
            />
          </div>
        </section>

        {/* Action buttons */}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={sessions.length === 0}
            className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-teal px-5 py-3 text-[18px] font-extrabold text-[#062B27] shadow disabled:opacity-50"
          >
            <Download className="h-5 w-5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            disabled={sessions.length === 0}
            className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo bg-white px-5 py-3 text-[18px] font-bold text-indigo disabled:opacity-50"
          >
            <Trash2 className="h-5 w-5" aria-hidden="true" />
            <span>Clear all data</span>
          </button>
        </div>

        {/* Session table */}
        <section
          aria-label="Pilot sessions table"
          className="overflow-x-auto rounded-3xl border-2 border-indigo/20 bg-white p-4 shadow-sm"
        >
          {sessions.length === 0 ? (
            <p className="p-4 text-[18px] font-medium text-[#1A1F36]/80">
              No pilot sessions recorded yet. Enable &ldquo;Pilot test
              mode&rdquo; in Settings to begin.
            </p>
          ) : (
            <table className="w-full min-w-[820px] border-collapse text-left text-[18px]">
              <thead>
                <tr className="border-b-2 border-cream text-indigo">
                  <th className="p-3 font-extrabold">Code</th>
                  <th className="p-3 font-extrabold">Lang</th>
                  <th className="p-3 font-extrabold">Guide</th>
                  <th className="p-3 font-extrabold">Time</th>
                  <th className="p-3 font-extrabold">Completed</th>
                  <th className="p-3 font-extrabold">Stuck / Rec</th>
                  <th className="p-3 font-extrabold">R / S / B / H</th>
                  <th className="p-3 font-extrabold">Safety</th>
                  <th className="p-3 font-extrabold">Text Fallback</th>
                  <th className="p-3 font-extrabold">Observer</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr
                    key={s.participantCode}
                    className="border-b border-cream last:border-b-0"
                  >
                    <td className="p-3 font-extrabold">{s.participantCode}</td>
                    <td className="p-3">{s.lang}</td>
                    <td className="p-3">{s.guideId ?? "-"}</td>
                    <td className="p-3">{getSessionDurationSeconds(s)}s</td>
                    <td className="p-3 font-bold">
                      {s.completed ? "Yes" : "No"}
                    </td>
                    <td className="p-3">
                      {s.stuckCount} / {s.recoveredCount}
                    </td>
                    <td className="p-3">
                      {s.repeatCount} / {s.simplifyCount} / {s.backCount} /{" "}
                      {s.helpCount}
                    </td>
                    <td className="p-3">{s.safetyCount}</td>
                    <td className="p-3">{s.textFallbackUsed ? "Yes" : "No"}</td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => setNotesFor(s)}
                        aria-label={`${s.observer ? "Edit" : "Add"} observer notes for ${s.participantCode}`}
                        className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-indigo/10 px-3 py-2 font-extrabold text-indigo hover:bg-indigo/20"
                      >
                        <ClipboardCheck
                          className="h-5 w-5"
                          aria-hidden="true"
                        />
                        <span>
                          {s.observer
                            ? `${s.observer.round} · ${s.observer.build}`
                            : "Add notes"}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {notesFor && (
        <ObserverNotesForm
          participantCode={
            notesFor.observer?.participantCode ?? notesFor.participantCode
          }
          initialNotes={notesFor.observer}
          onSave={(notes) => {
            savePilotSession({ ...notesFor, observer: notes });
            setSessions(loadPilotSessions());
            setNotesFor(null);
          }}
          onSkip={() => setNotesFor(null)}
        />
      )}
    </div>
  );
}
