/**
 * Demo mode scenario launcher panel.
 * Displays the clear disclosure "Demo mode: sample utterances, no microphone needed."
 * and four one-tap buttons for the scripted Tamil, Hindi, Mixed English, and Scam flows.
 */
"use client";

import { Play, Square } from "lucide-react";
import { DEMO_SCENARIOS, type DemoScenario } from "@/lib/demo";

interface DemoPanelProps {
  activeScenarioId: string | null;
  onPlayScenario: (scenario: DemoScenario) => void;
  onStopScenario: () => void;
}

export function DemoPanel({
  activeScenarioId,
  onPlayScenario,
  onStopScenario,
}: DemoPanelProps) {
  return (
    <section
      aria-label="Demo mode scenarios"
      className="rounded-3xl border-2 border-saffron bg-white p-5 shadow"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[18px] font-extrabold text-indigo">
          Demo mode: sample utterances, no microphone needed.
        </p>

        {activeScenarioId && (
          <button
            type="button"
            onClick={onStopScenario}
            className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo bg-cream px-4 py-2 text-[18px] font-bold text-indigo"
          >
            <Square className="h-5 w-5" aria-hidden="true" />
            <span>Stop Demo</span>
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {DEMO_SCENARIOS.map((scenario) => {
          const isRunning = activeScenarioId === scenario.id;
          return (
            <button
              key={scenario.id}
              type="button"
              onClick={() => onPlayScenario(scenario)}
              className={`inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 px-4 py-2 text-[18px] font-bold transition ${
                isRunning
                  ? "border-teal bg-teal text-[#062B27] shadow"
                  : "border-indigo/25 bg-cream text-[#1A1F36] hover:border-indigo"
              }`}
            >
              <Play className="h-5 w-5" aria-hidden="true" />
              <span>{scenario.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
