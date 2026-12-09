/**
 * Status strip shown while a pilot session is running: participant code,
 * a privacy reminder, a link to /pilot results and a "Stop pilot" button.
 */
import Link from "next/link";
import { ClipboardList, Square } from "lucide-react";

interface PilotStatusBarProps {
  participantCode: string;
  onStop: () => void;
}

export function PilotStatusBar({ participantCode, onStop }: PilotStatusBarProps) {
  return (
    <section
      aria-label="Pilot test session status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-teal bg-white px-5 py-4 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <ClipboardList className="h-6 w-6 shrink-0 text-[#0A6E62]" aria-hidden="true" />
        <div>
          <p className="text-[18px] font-extrabold text-indigo">
            Pilot session active: {participantCode}
          </p>
          <p className="text-[18px] text-[#334155]">
            Only anonymous counts are stored — no audio or transcripts.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/pilot"
          className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo/30 bg-cream px-4 py-2 text-[18px] font-bold text-indigo hover:border-indigo"
        >
          <ClipboardList className="h-5 w-5" aria-hidden="true" />
          <span>Pilot results</span>
        </Link>
        <button
          type="button"
          onClick={onStop}
          className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-indigo px-4 py-2 text-[18px] font-bold text-white shadow"
        >
          <Square className="h-5 w-5" aria-hidden="true" />
          <span>Stop pilot</span>
        </button>
      </div>
    </section>
  );
}
