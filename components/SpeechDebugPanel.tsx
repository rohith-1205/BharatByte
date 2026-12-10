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
      className="rounded-control border border-primary/30 bg-surface p-4 text-[14px] text-ink shadow-soft"
    >
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-bold text-primary">
          Speech Debug (?debug=1)
        </h3>
        <span className="rounded-full bg-page px-2.5 py-0.5 text-[12px] font-bold text-primary">
          {info.speechMode === "sarvam" ? "Sarvam" : "Browser"}
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
        <div>
          <dt className="text-[12px] font-medium text-muted">
            Speech mode
          </dt>
          <dd className="font-bold">
            {info.speechMode === "sarvam" ? "Sarvam" : "Browser"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-medium text-muted">
            Last /api/stt status
          </dt>
          <dd className="font-bold">
            {info.lastSttStatus !== null ? String(info.lastSttStatus) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-medium text-muted">
            Recording length
          </dt>
          <dd className="font-bold">
            {info.recordingDurationMs !== null
              ? `${info.recordingDurationMs} ms`
              : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-medium text-muted">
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
          <dt className="text-[12px] font-medium text-muted">
            Noise level
          </dt>
          <dd className="font-bold">
            {info.noiseLevel !== null ? info.noiseLevel.toFixed(4) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-medium text-muted">
            Threshold
          </dt>
          <dd className="font-bold">
            {info.threshold !== null ? info.threshold.toFixed(4) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] font-medium text-muted">
            Transcript length
          </dt>
          <dd className="font-bold">{info.transcriptLength} chars</dd>
        </div>
        <div>
          <dt className="text-[12px] font-medium text-muted">
            Confidence
          </dt>
          <dd className="font-bold">{info.confidence.toFixed(2)}</dd>
        </div>
      </dl>
    </section>
  );
}
