/**
 * "Observer notes" form, shown after each pilot session (and from /pilot rows).
 * Big tap targets, fixed choices only (no free-text names), and one short note
 * with a visible "No names or personal details" warning. Saving calls onSave;
 * the caller stores the notes in localStorage only. Nothing is sent anywhere.
 */
"use client";

import { useState } from "react";
import { AlertTriangle, ClipboardCheck, Minus, Plus, X } from "lucide-react";
import {
  BUILD_OPTIONS,
  emptyObserverNotes,
  HINT_OPTIONS,
  INTEREST_OPTIONS,
  NOTE_MAX_LENGTH,
  OPTION_LABELS,
  PARTICIPANT_CODE_PATTERN,
  RATING_OPTIONS,
  ROUND_OPTIONS,
  sanitizeObserverNotes,
  SCAM_OPTIONS,
  SCREENSHOT_OPTIONS,
  YES_NO_OPTIONS,
  type ObserverNotes,
} from "@/lib/pilotObserver";

interface ObserverNotesFormProps {
  /** The session's anonymous code, e.g. "P3". */
  participantCode: string;
  /** Existing notes to edit (optional). */
  initialNotes?: ObserverNotes;
  onSave: (notes: ObserverNotes) => void;
  onSkip: () => void;
}

/** One row of big, tappable choice buttons (behaves like a radio group). */
function ChoiceRow<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (next: T) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-[18px] font-extrabold text-indigo">
        {label}
      </legend>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex flex-wrap gap-2"
      >
        {options.map((option) => {
          const selected = value === option;
          const text = OPTION_LABELS[String(option)] ?? String(option);
          return (
            <button
              key={String(option)}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${label}: ${text}`}
              onClick={() => onChange(option)}
              className={`min-h-[56px] min-w-[72px] rounded-2xl border-2 px-4 text-[18px] font-extrabold transition ${
                selected
                  ? "border-indigo bg-gradient-to-r from-indigo to-[#5B3FA8] text-white shadow-md"
                  : "border-indigo/25 bg-white text-indigo hover:border-indigo"
              }`}
            >
              {text}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** A big minus / number / plus counter. */
function Counter({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-cream px-3 py-2">
      <span className="text-[18px] font-bold text-[#1A1F36]">{label}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={`${label}: less`}
          disabled={value <= 0}
          onClick={() => onChange(value - 1)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-indigo shadow disabled:opacity-40"
        >
          <Minus className="h-6 w-6" aria-hidden="true" />
        </button>
        <output
          aria-label={label}
          className="w-10 text-center text-[24px] font-extrabold text-indigo"
        >
          {value}
        </output>
        <button
          type="button"
          aria-label={`${label}: more`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="flex h-14 w-14 items-center justify-center rounded-2xl bg-saffron text-[#1A1F36] shadow disabled:opacity-40"
        >
          <Plus className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function ObserverNotesForm({
  participantCode,
  initialNotes,
  onSave,
  onSkip,
}: ObserverNotesFormProps) {
  const [notes, setNotes] = useState(
    () => initialNotes ?? emptyObserverNotes(participantCode),
  );

  /** Updates one field of the notes. */
  function set<K extends keyof typeof notes>(key: K, value: (typeof notes)[K]) {
    setNotes((prev) => ({ ...prev, [key]: value }));
  }

  const codeValid = PARTICIPANT_CODE_PATTERN.test(
    notes.participantCode.trim().toUpperCase(),
  );
  const canSave = codeValid && notes.round !== null && notes.build !== null;

  function handleSave() {
    if (!canSave || notes.round === null || notes.build === null) return;
    onSave(
      sanitizeObserverNotes({
        ...notes,
        round: notes.round,
        build: notes.build,
      }),
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Observer notes"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-[#1A1F36]/60 sm:items-center sm:p-4"
    >
      <div className="max-h-[94vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-t-3xl border-t-4 border-teal bg-white p-5 text-[#1A1F36] shadow-2xl sm:rounded-3xl sm:border-4">
        <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-indigo via-[#5B3FA8] to-teal p-4 text-white">
          <ClipboardCheck className="h-8 w-8 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-[24px] font-extrabold">Observer notes</h2>
            <p className="text-[18px] font-semibold opacity-90">
              Saved on this phone only. Tap the answers.
            </p>
          </div>
        </div>

        {/* Anonymous participant code: the same person keeps the same code in every round */}
        <div className="space-y-2">
          <label
            htmlFor="observer-participant-code"
            className="block text-[18px] font-extrabold text-indigo"
          >
            Participant code (e.g. P3, never a name)
          </label>
          <input
            id="observer-participant-code"
            type="text"
            inputMode="text"
            autoComplete="off"
            maxLength={4}
            value={notes.participantCode}
            onChange={(e) =>
              set("participantCode", e.target.value.toUpperCase())
            }
            className={`min-h-[56px] w-40 rounded-2xl border-2 px-4 text-[22px] font-extrabold ${
              codeValid ? "border-indigo/30" : "border-saffron"
            }`}
          />
        </div>

        <ChoiceRow
          label="Round"
          options={ROUND_OPTIONS}
          value={notes.round}
          onChange={(v) => set("round", v)}
        />
        <ChoiceRow
          label="Build"
          options={BUILD_OPTIONS}
          value={notes.build}
          onChange={(v) => set("build", v)}
        />
        <ChoiceRow
          label="Hints given"
          options={HINT_OPTIONS}
          value={notes.hints}
          onChange={(v) => set("hints", v)}
        />
        <ChoiceRow
          label="Finished alone"
          options={YES_NO_OPTIONS}
          value={notes.finishedAlone}
          onChange={(v) => set("finishedAlone", v)}
        />

        <fieldset className="space-y-2">
          <legend className="text-[18px] font-extrabold text-indigo">
            Voice understood first try
          </legend>
          <Counter
            label="Voice commands"
            value={notes.voiceCommands}
            max={99}
            onChange={(v) => {
              set("voiceCommands", v);
              if (notes.voiceUnderstoodFirstTry > v)
                set("voiceUnderstoodFirstTry", v);
            }}
          />
          <Counter
            label="Understood first try"
            value={notes.voiceUnderstoodFirstTry}
            max={notes.voiceCommands}
            onChange={(v) => set("voiceUnderstoodFirstTry", v)}
          />
        </fieldset>

        <ChoiceRow
          label="Scam warning understood"
          options={SCAM_OPTIONS}
          value={notes.scamWarningUnderstood}
          onChange={(v) => set("scamWarningUnderstood", v)}
        />
        <ChoiceRow
          label="Screenshot attempt 1 (no coaching)"
          options={SCREENSHOT_OPTIONS}
          value={notes.screenshotAttempt1}
          onChange={(v) => set("screenshotAttempt1", v)}
        />
        <ChoiceRow
          label="Screenshot attempt 2 (after one demonstration)"
          options={SCREENSHOT_OPTIONS}
          value={notes.screenshotAttempt2}
          onChange={(v) => set("screenshotAttempt2", v)}
        />
        <ChoiceRow
          label="Would use again (1-5)"
          options={RATING_OPTIONS}
          value={notes.wouldUseAgain}
          onChange={(v) => set("wouldUseAgain", v)}
        />
        <ChoiceRow
          label="Family interest at Rs 49 a month"
          options={INTEREST_OPTIONS}
          value={notes.familyInterestRs49}
          onChange={(v) => set("familyInterestRs49", v)}
        />

        <div className="space-y-2">
          <label
            htmlFor="observer-note"
            className="block text-[18px] font-extrabold text-indigo"
          >
            Short note (optional)
          </label>
          <p
            role="note"
            className="flex items-center gap-2 rounded-2xl border-2 border-saffron bg-[#FFF1DC] px-4 py-2 text-[18px] font-extrabold text-[#7A3E00]"
          >
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>No names or personal details</span>
          </p>
          <textarea
            id="observer-note"
            rows={2}
            maxLength={NOTE_MAX_LENGTH}
            value={notes.note}
            onChange={(e) => set("note", e.target.value)}
            className="w-full rounded-2xl border-2 border-indigo/25 p-3 text-[18px]"
          />
        </div>

        <div className="sticky bottom-0 flex flex-col gap-3 bg-white pt-2 sm:flex-row">
          <button
            type="button"
            disabled={!canSave}
            onClick={handleSave}
            className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-2xl bg-teal px-5 py-3 text-[20px] font-extrabold text-[#062B27] shadow-md disabled:opacity-50"
          >
            <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
            <span>Save notes</span>
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-indigo/30 bg-white px-5 py-3 text-[18px] font-bold text-indigo"
          >
            <X className="h-6 w-6" aria-hidden="true" />
            <span>Skip</span>
          </button>
        </div>
        {!canSave && (
          <p className="text-[18px] font-semibold text-[#475569]">
            Choose a round and a build (and a code like P3) to save.
          </p>
        )}
      </div>
    </div>
  );
}
