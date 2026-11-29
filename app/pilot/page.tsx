/**
 * Pilot Evaluation Summary Page (/pilot).
 * Displays aggregate completion, average time, recovery rate (recovered / stuck),
 * and help requests across anonymous local sessions, plus a session table,
 * "Export CSV", and "Clear all data".
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Trash2 } from "lucide-react";
import {
  clearPilotSessions,
  computePilotSummary,
  getSessionDurationSeconds,
  loadPilotSessions,
  pilotSessionsToCsv,
  type PilotSession,
} from "@/lib/pilot";

export default function PilotPage() {
  const [sessions, setSessions] = useState<PilotSession[]>([]);

  useEffect(() => {
    setSessions(loadPilotSessions());
  }, []);

  const summary = computePilotSummary(sessions);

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

        {/* Summary metric cards */}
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
          </div>

          <div className="rounded-3xl border-2 border-indigo/20 bg-white p-5 shadow-sm">
            <p className="text-[18px] font-bold text-[#1A1F36]/75">
              Average time
            </p>
            <p className="mt-1 text-[28px] font-extrabold text-indigo">
              {summary.averageTimeSeconds}s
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

        {/* Summary table */}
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
            <table className="w-full min-w-[720px] border-collapse text-left text-[18px]">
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
                    <td className="p-3">
                      {s.textFallbackUsed ? "Yes" : "No"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
