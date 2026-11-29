/**
 * Demo mode persona story cards panel.
 * Displays the clear disclosure "Demo mode: sample utterances, no microphone needed."
 * and story cards for Kamala, Ramesh, Mixed speech, Scam, WhatsApp, and Uber
 * with avatar initials, language & feature badges, live progress bar, and Play/Stop actions.
 */
"use client";

import { Play, Square } from "lucide-react";
import { DEMO_SCENARIOS, type DemoScenario } from "@/lib/demo";

interface StoryMeta {
  initials: string;
  avatarBg: string;
  persona: string;
  langBadge: string;
  featureBadge: string;
}

export const STORY_META: Record<DemoScenario["id"], StoryMeta> = {
  tamil: {
    initials: "K",
    avatarBg: "bg-saffron text-[#1A1F36]",
    persona: "Kamala, 68, Chennai · Stuck on Swiggy address · Tamil",
    langBadge: "Tamil",
    featureBadge: "Talk me through it",
  },
  hindi: {
    initials: "R",
    avatarBg: "bg-indigo text-white",
    persona: "Ramesh, 72, Lucknow · Doesn't understand a step · Hindi",
    langBadge: "Hindi",
    featureBadge: "Talk me through it",
  },
  mixed_english: {
    initials: "M",
    avatarBg: "bg-teal text-[#062B27]",
    persona: "Mixed speech · Gets stuck, describes the screen · English + Hindi",
    langBadge: "English + Hindi",
    featureBadge: "Tell me what you see",
  },
  scam: {
    initials: "K",
    avatarBg: "bg-rose text-white",
    persona: "A scam call · Someone asks for the OTP · Tamil",
    langBadge: "Tamil",
    featureBadge: "Keep me safe",
  },
  whatsapp_ta: {
    initials: "L",
    avatarBg: "bg-teal text-[#062B27]",
    persona: "Video call to her son · WhatsApp · Tamil",
    langBadge: "Tamil",
    featureBadge: "Talk me through it",
  },
  uber_hi: {
    initials: "R",
    avatarBg: "bg-[#1A1F36] text-white",
    persona: "Booking an auto to the hospital · Uber · Hindi",
    langBadge: "Hindi",
    featureBadge: "Talk me through it",
  },
};

interface DemoPanelProps {
  activeScenarioId: string | null;
  progressCurrent?: number;
  progressTotal?: number;
  onPlayScenario: (scenario: DemoScenario) => void;
  onStopScenario: () => void;
}

export function DemoPanel({
  activeScenarioId,
  progressCurrent = 0,
  progressTotal = 0,
  onPlayScenario,
  onStopScenario,
}: DemoPanelProps) {
  return (
    <section
      aria-label="Demo mode scenarios"
      className="rounded-3xl border-2 border-saffron bg-white p-5 shadow"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-extrabold text-indigo">
            Try a Persona Story
          </h2>
          <p className="text-[18px] font-bold text-[#1A1F36]/80">
            Demo mode: sample utterances, no microphone needed.
          </p>
        </div>

        {activeScenarioId && (
          <button
            type="button"
            onClick={onStopScenario}
            aria-label="Stop Demo"
            className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo bg-cream px-4 py-2 text-[18px] font-bold text-indigo"
          >
            <Square className="h-5 w-5" aria-hidden="true" />
            <span>Stop Demo</span>
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {DEMO_SCENARIOS.map((scenario) => {
          const meta = STORY_META[scenario.id];
          const isRunning = activeScenarioId === scenario.id;
          const pct =
            isRunning && progressTotal > 0
              ? Math.min(100, Math.round((progressCurrent / progressTotal) * 100))
              : 0;

          return (
            <article
              key={scenario.id}
              className={`flex flex-col justify-between gap-3 rounded-2xl border-2 p-4 transition ${
                isRunning
                  ? "border-teal bg-teal/10 shadow-sm"
                  : "border-indigo/20 bg-cream"
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[18px] font-extrabold shadow-sm ${meta.avatarBg}`}
                >
                  {meta.initials}
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-[18px] font-extrabold leading-snug text-[#1A1F36]">
                    {meta.persona}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[14px] font-bold text-indigo ring-1 ring-indigo/20">
                      {meta.langBadge}
                    </span>
                    <span className="rounded-full bg-indigo/10 px-2.5 py-0.5 text-[14px] font-bold text-indigo">
                      {meta.featureBadge}
                    </span>
                  </div>
                </div>
              </div>

              {isRunning && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[14px] font-bold text-[#062B27]">
                    <span>Playing story</span>
                    <span>
                      Turn {progressCurrent} of {progressTotal}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-teal transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2">
                {isRunning ? (
                  <button
                    type="button"
                    onClick={onStopScenario}
                    aria-label={`Stop ${scenario.label}`}
                    className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-indigo bg-white px-4 py-2 text-[18px] font-extrabold text-indigo"
                  >
                    <Square className="h-5 w-5" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onPlayScenario(scenario)}
                    aria-label={scenario.label}
                    className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-indigo px-4 py-2 text-[18px] font-extrabold text-white shadow-sm hover:brightness-110"
                  >
                    <Play className="h-5 w-5" aria-hidden="true" />
                    <span>Play</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
