/**
 * Family-side preview dialog for a taught guide.
 * Reuses the elder's PhoneFrame ("real_app" view + "Taught by <family>" badge)
 * and speaks each step aloud in the guide's language using lib/speech.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Play,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { PhoneFrame } from "@/components/PhoneFrame";
import type { GuideV2 } from "@/lib/contracts/guide";
import { speak, stopAllSpeech } from "@/lib/speech";
import { stopAllAudio } from "@/lib/stopAll";
import type { Lang } from "@/lib/types";

interface GuidePreviewModalProps {
  guide: GuideV2;
  appName: string;
  familyName: string;
  onClose: () => void;
}

export function GuidePreviewModal({
  guide,
  appName,
  familyName,
  onClose,
}: GuidePreviewModalProps) {
  const guideLang: Lang = guide.languages?.[0] ?? "en";
  const steps = guide.steps;
  const [stepIndex, setStepIndex] = useState(0);
  const [playingAll, setPlayingAll] = useState(false);
  const playAllTokenRef = useRef(0);

  const currentStep = steps[stepIndex] ?? steps[0];
  const guideTitle = guide.title[guideLang] ?? guide.title.en ?? appName;
  const stepText =
    currentStep?.instruction_text[guideLang] ??
    currentStep?.instruction_text.en ??
    "";
  const simpleText =
    currentStep?.simple_text[guideLang] ?? currentStep?.simple_text.en ?? "";

  useEffect(() => {
    return () => {
      playAllTokenRef.current += 1;
      stopAllAudio();
    };
  }, []);

  function stopPlayback() {
    playAllTokenRef.current += 1;
    setPlayingAll(false);
    stopAllAudio();
    stopAllSpeech();
  }

  async function handlePlayStep(index = stepIndex) {
    stopPlayback();
    const target = steps[index];
    if (!target) return;
    const text =
      target.instruction_text[guideLang] ?? target.instruction_text.en ?? "";
    if (!text) return;
    await speak(text, guideLang);
  }

  async function handlePlayAll() {
    if (playingAll) {
      stopPlayback();
      return;
    }
    const token = ++playAllTokenRef.current;
    setPlayingAll(true);
    for (let i = 0; i < steps.length; i += 1) {
      if (playAllTokenRef.current !== token) break;
      setStepIndex(i);
      const text =
        steps[i]?.instruction_text[guideLang] ??
        steps[i]?.instruction_text.en ??
        "";
      if (text) {
        await speak(text, guideLang);
      }
    }
    if (playAllTokenRef.current === token) {
      setPlayingAll(false);
    }
  }

  function handleClose() {
    stopPlayback();
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${guideTitle}`}
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-ink/60 p-4"
    >
      <div className="mx-auto my-4 w-full max-w-4xl space-y-5 rounded-card border border-primary bg-page p-5 shadow-soft sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center rounded-full bg-success/15 px-3 py-1 text-[14px] font-bold text-success-ink">
              Taught by {familyName}
            </span>
            <h2 className="font-display mt-1 text-[24px] font-bold text-primary">
              {guideTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close preview"
            className="inline-flex min-h-[56px] items-center gap-2 rounded-control border border-primary/25 bg-surface px-4 py-2 text-[18px] font-bold text-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <PhoneFrame
              screen="real_app"
              highlightTarget={null}
              contextLabel={`${appName} · ${guideTitle} · Step ${stepIndex + 1} of ${steps.length}`}
              subtitleLabel={`${appName} · on your phone`}
              appName={appName}
              familyBadge={`Taught by ${familyName}`}
            />
          </div>

          <div className="space-y-4 rounded-card border border-primary/15 bg-surface p-5 shadow-soft lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-primary-soft px-4 py-1 text-[16px] font-bold text-primary">
                Step {stepIndex + 1} of {steps.length}
              </span>
              <span className="text-[16px] font-bold text-primary">
                {appName}
              </span>
            </div>

            <p className="break-words text-[24px] font-bold leading-snug text-ink">
              {stepText}
            </p>
            {simpleText && simpleText !== stepText && (
              <p className="break-words text-[18px] font-medium text-muted">
                Simpler: {simpleText}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handlePlayStep()}
                aria-label={`Play step ${stepIndex + 1}`}
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[18px] font-bold text-white"
              >
                <Volume2 className="h-5 w-5" aria-hidden="true" />
                <span>Play</span>
              </button>

              <button
                type="button"
                onClick={() => void handlePlayAll()}
                aria-label={playingAll ? "Stop playing" : "Play all steps"}
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[18px] font-bold text-white hover:bg-primary-hover"
              >
                {playingAll ? (
                  <>
                    <Square className="h-5 w-5" aria-hidden="true" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5" aria-hidden="true" />
                    <span>Play all</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  setStepIndex((idx) => Math.max(0, idx - 1));
                }}
                disabled={stepIndex === 0}
                aria-label="Previous step"
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-control border border-line bg-page px-4 py-3 text-[18px] font-bold text-ink disabled:opacity-50"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  setStepIndex((idx) => Math.min(steps.length - 1, idx + 1));
                }}
                disabled={stepIndex >= steps.length - 1}
                aria-label="Next step"
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-control border border-line bg-page px-4 py-3 text-[18px] font-bold text-ink disabled:opacity-50"
              >
                <span>Next</span>
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
