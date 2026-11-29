/**
 * Optional speech diagnostics panel shown only when ?debug=1 is in the URL.
 * Displays mode, last /api/stt status, recording duration, speech detection,
 * noise level, adaptive threshold, transcript length, and confidence.
 * Never displays raw or redacted transcript text.
 */
"use client";

import type { SpeechDebugInfo } from "@/lib/speech";

interface SpeechDebugPanelProps {
  info: SpeechDebugInfo;
}

export function SpeechDebugPanel({ info }: SpeechDebugPanelProps) {
  return (
    <section
      aria-label="Speech debug panel"
      className="rounded-2xl border border-indigo/30 bg-white p-4 text-[14px] text-[#1A1F36] shadow-sm"
    >
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-extrabold uppercase tracking-wide text-indigo">
          Speech Debug (?debug=1)
        </h3>
        <span className="rounded-full bg-cream px-2.5 py-0.5 text-[12px] font-bold text-indigo">
          {info.speechMode === "sarvam" ? "Sarvam" : "Browser"}
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
        <div>
          <dt className="text-[12px] font-semibold text-[#475569]">
            Speech mode
          </dt>
          <dd className="font-bold">
            {info.speechMode === "sarvam" ? "Sarvam" : "Browser"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold text-[#475569]">
            Last /api/stt status
          </dt>
          <dd className="font-bold">
            {info.lastSttStatus !== null ? String(info.lastSttStatus) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold text-[#475569]">
            Recording length
          </dt>
          <dd className="font-bold">
            {info.recordingDurationMs !== null
              ? `${info.recordingDurationMs} ms`
              : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold text-[#475569]">
            Speech detected
          </dt>
          <dd className="font-bold">
            {info.speechDetected === null
              ? "—"
              : info.speechDetected
                ? "Yes"
                : "No"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold text-[#475569]">
            Noise level
          </dt>
          <dd className="font-bold">
            {info.noiseLevel !== null ? info.noiseLevel.toFixed(4) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold text-[#475569]">
            Threshold
          </dt>
          <dd className="font-bold">
            {info.threshold !== null ? info.threshold.toFixed(4) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold text-[#475569]">
            Transcript length
          </dt>
          <dd className="font-bold">{info.transcriptLength} chars</dd>
        </div>
        <div>
          <dt className="text-[12px] font-semibold text-[#475569]">
            Confidence
          </dt>
          <dd className="font-bold">{info.confidence.toFixed(2)}</dd>
        </div>
      </dl>
    </section>
  );
}
