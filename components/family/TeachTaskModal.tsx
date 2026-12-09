/**
 * Mobile-first full-screen modal for "Teach <name> a task":
 * Step A (basics + start phrases), Step B (dictation split or per-step mics +
 * editable button target_words + safety check), and Step C (TTS step preview + approve).
 * Can open with the task title prefilled from an elder's "teach me" alert, and
 * (only when an LLM is configured) offers "Draft steps with AI". An AI draft is
 * clearly labelled, always linted, and never published without the Approve tap.
 */
"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Mic,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import type { GuideV2 } from "@/lib/contracts/guide";
import type { TeachSafetyProblem } from "@/lib/contracts/teach";
import {
  compileFamilyGuide,
  saveFamilyGuide,
  saveFamilyGuideVersion,
  type FamilyElderSummary,
  type FamilyGuideItem,
} from "@/lib/familyClient";
import { listenOnce, speak } from "@/lib/speech";
import type { Lang } from "@/lib/types";

interface StepDraftRow {
  text: string;
  targetWords: string[];
  targetDraft: string;
}

interface TeachTaskModalProps {
  elder: FamilyElderSummary;
  llmAvailable: boolean;
  editingGuide?: FamilyGuideItem | null;
  /** Prefills "Task title", e.g. from an elder's "teach me" request. */
  initialTaskTitle?: string;
  onClose: () => void;
  onSaved: () => void;
}

const LANGUAGE_DISPLAY: Record<Lang, string> = {
  ta: "தமிழ் (Tamil)",
  hi: "हिंदी (Hindi)",
  en: "English",
};

function initialStepRows(
  editingGuide: FamilyGuideItem | null | undefined,
  lang: Lang
): StepDraftRow[] {
  if (!editingGuide?.currentGuide?.steps?.length) {
    return [{ text: "", targetWords: [], targetDraft: "" }];
  }
  return editingGuide.currentGuide.steps.map((step) => ({
    text: step.instruction_text[lang] ?? "",
    targetWords: [...(step.target_words ?? [])],
    targetDraft: "",
  }));
}

export function TeachTaskModal({
  elder,
  llmAvailable,
  editingGuide = null,
  initialTaskTitle = "",
  onClose,
  onSaved,
}: TeachTaskModalProps) {
  const lang = elder.language;
  const initialApp = editingGuide?.app ?? "";
  const initialTask = editingGuide?.task ?? initialTaskTitle;

  // Step A: basics
  const [appName, setAppName] = useState(initialApp);
  const [taskTitle, setTaskTitle] = useState(initialTask);
  const [phrases, setPhrases] = useState<string[]>(() => {
    if (!editingGuide?.currentGuide?.start_phrases) return [];
    const autoBase = new Set(
      [initialTask, initialApp, `${initialApp} ${initialTask}`].map((s) =>
        s.trim().toLowerCase()
      )
    );
    return editingGuide.currentGuide.start_phrases
      .filter((p) => !autoBase.has(p.trim().toLowerCase()))
      .slice(0, 5);
  });
  const [phraseDraft, setPhraseDraft] = useState("");

  // Step B: steps (bulk dictation or individual boxes)
  const [dictatedBlock, setDictatedBlock] = useState("");
  const [stepRows, setStepRows] = useState<StepDraftRow[]>(() =>
    initialStepRows(editingGuide, lang)
  );
  const [tidyWithAI, setTidyWithAI] = useState(false);
  // "Draft steps with AI": busy flag + whether the current steps came from AI.
  const [aiDrafting, setAiDrafting] = useState(false);
  const [isAiDraft, setIsAiDraft] = useState(false);

  // Recording / TTS / compile / save states
  const [listeningSlot, setListeningSlot] = useState<string | null>(null);
  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [compiledDraft, setCompiledDraft] = useState<GuideV2 | null>(null);
  const [problems, setProblems] = useState<TeachSafetyProblem[]>([]);
  const [canApprove, setCanApprove] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [celebratingTask, setCelebratingTask] = useState<string | null>(null);

  function markDirty() {
    setCanApprove(false);
  }

  function handleAddPhrase() {
    const clean = phraseDraft.trim();
    if (!clean || phrases.length >= 5) return;
    if (!phrases.some((p) => p.toLowerCase() === clean.toLowerCase())) {
      setPhrases((prev) => [...prev, clean]);
    }
    setPhraseDraft("");
    markDirty();
  }

  function handleStepTextChange(idx: number, nextText: string) {
    setStepRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, text: nextText } : row))
    );
    markDirty();
  }

  function handleAddStep() {
    if (stepRows.length >= 8) return;
    setStepRows((prev) => [
      ...prev,
      { text: "", targetWords: [], targetDraft: "" },
    ]);
    markDirty();
  }

  function handleRemoveStep(idx: number) {
    if (stepRows.length <= 1) return;
    setStepRows((prev) => prev.filter((_, i) => i !== idx));
    markDirty();
  }

  function handleAddTargetWord(idx: number) {
    setStepRows((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const word = row.targetDraft.trim();
        if (!word) return row;
        if (
          row.targetWords.some((w) => w.toLowerCase() === word.toLowerCase())
        ) {
          return { ...row, targetDraft: "" };
        }
        return {
          ...row,
          targetWords: [...row.targetWords, word],
          targetDraft: "",
        };
      })
    );
    markDirty();
  }

  function handleRemoveTargetWord(stepIdx: number, wordIdx: number) {
    setStepRows((prev) =>
      prev.map((row, i) =>
        i === stepIdx
          ? {
              ...row,
              targetWords: row.targetWords.filter((_, wI) => wI !== wordIdx),
            }
          : row
      )
    );
    markDirty();
  }

  async function handleDictateInto(target: "all" | number) {
    const slot = target === "all" ? "all" : `step_${target}`;
    setListeningSlot(slot);
    setFormError(null);
    const res = await listenOnce(lang);
    setListeningSlot(null);

    const transcript = res.text.trim();
    if (!transcript) return;

    if (target === "all") {
      setDictatedBlock((prev) =>
        prev.trim() ? `${prev.trim()}\n${transcript}` : transcript
      );
    } else {
      handleStepTextChange(target, transcript);
    }
  }

  async function runCompile(mode: "split" | "steps") {
    const app = appName.trim();
    const task = taskTitle.trim();
    if (!app || !task) {
      setFormError("Please enter both the app name and the task title.");
      return;
    }

    if (mode === "split" && !dictatedBlock.trim()) {
      setFormError("Type or speak the steps above before splitting.");
      return;
    }

    const nonEmptySteps = stepRows.map((r) => r.text.trim()).filter(Boolean);
    if (mode === "steps" && nonEmptySteps.length === 0) {
      setFormError("Please add at least one step first.");
      return;
    }

    setFormError(null);
    setChecking(true);
    const res = await compileFamilyGuide({
      elderId: elder.id,
      language: lang,
      app,
      task,
      ...(mode === "split"
        ? { dictatedText: dictatedBlock.trim() }
        : { steps: nonEmptySteps }),
      phrases,
      tidyWithAI: llmAvailable ? tidyWithAI : false,
    });
    setChecking(false);

    if (!res.ok) {
      setFormError(res.message);
      setCanApprove(false);
      return;
    }

    const serverDraft = res.data.draft;
    // Sync step rows from server response while preserving user-edited target_words when in "steps" mode.
    const nextRows: StepDraftRow[] = serverDraft.steps.map((s, idx) => {
      const existingTargets = mode === "steps" ? stepRows[idx]?.targetWords : [];
      const mergedTargets =
        existingTargets && existingTargets.length > 0
          ? existingTargets
          : [...(s.target_words ?? [])];
      return {
        text: s.instruction_text[lang] ?? "",
        targetWords: mergedTargets,
        targetDraft: "",
      };
    });

    const syncedDraft: GuideV2 = {
      ...serverDraft,
      steps: serverDraft.steps.map((s, idx) => ({
        ...s,
        target_words: nextRows[idx]?.targetWords ?? s.target_words,
      })),
    };

    setStepRows(nextRows);
    setCompiledDraft(syncedDraft);
    setProblems(res.data.safety.problems);
    setCanApprove(res.data.safety.ok);
  }

  /**
   * Asks the server to draft steps with AI from the app name, task title and the
   * parent's language. The server lints the draft; we only fill the boxes, and
   * the family still has to check every step and tap Approve.
   */
  async function handleDraftWithAI() {
    const app = appName.trim();
    const task = taskTitle.trim();
    if (!app || !task) {
      setFormError("Please enter both the app name and the task title.");
      return;
    }

    setFormError(null);
    setAiDrafting(true);
    const res = await compileFamilyGuide({
      elderId: elder.id,
      language: lang,
      app,
      task,
      phrases,
      draftWithAI: true,
    });
    setAiDrafting(false);

    if (!res.ok) {
      setFormError(res.message);
      setCanApprove(false);
      return;
    }

    const draft = res.data.draft;
    setStepRows(
      draft.steps.map((step) => ({
        text: step.instruction_text[lang] ?? "",
        targetWords: [...(step.target_words ?? [])],
        targetDraft: "",
      }))
    );
    setCompiledDraft(draft);
    setProblems(res.data.safety.problems);
    // Approve only becomes tappable; nothing is published until the family taps it.
    setCanApprove(res.data.safety.ok);
    setIsAiDraft(true);
  }

  async function handlePlayStep(idx: number) {
    const text = stepRows[idx]?.text.trim();
    if (!text) return;
    setPlayingIdx(idx);
    await speak(text, lang);
    setPlayingIdx(null);
  }

  async function handleApprove() {
    if (!canApprove || !compiledDraft) return;
    setFormError(null);
    setSaving(true);

    // Ensure any last target_words chip edits are baked into the submitted guide.
    const finalGuide: GuideV2 = {
      ...compiledDraft,
      steps: compiledDraft.steps.map((step, idx) => {
        const row = stepRows[idx];
        const text = row?.text.trim() || step.instruction_text[lang] || "";
        return {
          ...step,
          instruction_text: { [lang]: text },
          simple_text: { [lang]: text },
          target_words: row ? row.targetWords : step.target_words,
        };
      }),
    };

    const res = editingGuide
      ? await saveFamilyGuideVersion(editingGuide.id, finalGuide)
      : await saveFamilyGuide(elder.id, finalGuide);
    setSaving(false);

    if (!res.ok) {
      if (res.problems && res.problems.length > 0) {
        setProblems(res.problems);
        setCanApprove(false);
      }
      setFormError(res.message);
      return;
    }

    onSaved();
    setCelebratingTask(taskTitle.trim());
  }

  const stepProblemMap = new Map<number, string[]>();
  const generalProblems: string[] = [];
  for (const p of problems) {
    if (p.stepIndex < stepRows.length) {
      const list = stepProblemMap.get(p.stepIndex) ?? [];
      list.push(p.reason);
      stepProblemMap.set(p.stepIndex, list);
    } else {
      generalProblems.push(p.reason);
    }
  }

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Teach ${elder.displayName} a task`}
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 18 }}
      className="fixed inset-0 z-50 overflow-y-auto bg-[#FFF8EE] px-4 py-6 text-[#1A1F36]"
    >
      <div className="mx-auto max-w-2xl space-y-6 pb-10">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[26px] font-extrabold text-[#2B3A8F]">
            {editingGuide
              ? `Edit '${editingGuide.task}'`
              : `Teach ${elder.displayName} a task`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close teach modal"
            className="inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl border-2 border-[#2B3A8F]/25 bg-white px-4 py-2 text-[18px] font-bold text-[#2B3A8F]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        {celebratingTask ? (
          <motion.section
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-5 rounded-3xl border-2 border-[#0E9F8E] bg-white p-8 text-center shadow-md"
          >
            <CheckCircle2
              className="mx-auto h-16 w-16 text-[#0E9F8E]"
              aria-hidden="true"
            />
            <p className="text-[28px] leading-snug font-extrabold text-[#2B3A8F]">
              {elder.displayName} can now ask for &apos;{celebratingTask}&apos;
            </p>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[56px] w-full items-center justify-center rounded-2xl bg-[#0E9F8E] px-6 py-3 text-[20px] font-extrabold text-[#062B27]"
            >
              Done
            </button>
          </motion.section>
        ) : (
          <>
            {/* Step A: Basics */}
            <section className="space-y-4 rounded-3xl border-2 border-[#2B3A8F]/15 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[22px] font-extrabold text-[#2B3A8F]">
                  Step A: The basics
                </h3>
                <span className="rounded-full bg-[#2B3A8F]/10 px-4 py-1 text-[16px] font-extrabold text-[#2B3A8F]">
                  Language: {LANGUAGE_DISPLAY[lang]}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="teach-app"
                    className="block text-[18px] font-bold text-[#1A1F36]"
                  >
                    App name
                  </label>
                  <input
                    id="teach-app"
                    type="text"
                    value={appName}
                    onChange={(e) => {
                      setAppName(e.target.value);
                      markDirty();
                    }}
                    placeholder="e.g. YouTube"
                    className="mt-1.5 min-h-[56px] w-full rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE]/60 px-4 text-[18px] font-semibold focus:border-[#2B3A8F] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="teach-task"
                    className="block text-[18px] font-bold text-[#1A1F36]"
                  >
                    Task title
                  </label>
                  <input
                    id="teach-task"
                    type="text"
                    value={taskTitle}
                    onChange={(e) => {
                      setTaskTitle(e.target.value);
                      markDirty();
                    }}
                    placeholder="e.g. Search for a song"
                    className="mt-1.5 min-h-[56px] w-full rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE]/60 px-4 text-[18px] font-semibold focus:border-[#2B3A8F] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="teach-phrase-input"
                  className="block text-[18px] font-bold text-[#1A1F36]"
                >
                  How might {elder.displayName} ask for this? (optional, up to 5)
                </label>
                <div className="flex gap-2">
                  <input
                    id="teach-phrase-input"
                    type="text"
                    value={phraseDraft}
                    onChange={(e) => setPhraseDraft(e.target.value)}
                    disabled={phrases.length >= 5}
                    placeholder="e.g. play Tamil song"
                    className="min-h-[56px] flex-1 rounded-2xl border-2 border-[#2B3A8F]/20 bg-[#FFF8EE]/60 px-4 text-[18px]"
                  />
                  <button
                    type="button"
                    disabled={phrases.length >= 5 || !phraseDraft.trim()}
                    onClick={handleAddPhrase}
                    className="inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl bg-[#2B3A8F] px-4 text-[18px] font-extrabold text-white disabled:opacity-50"
                  >
                    <Plus className="h-5 w-5" aria-hidden="true" />
                    <span>Add</span>
                  </button>
                </div>

                {phrases.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {phrases.map((phrase) => (
                      <span
                        key={phrase}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#2B3A8F]/25 bg-[#FFF8EE] px-3.5 py-1.5 text-[16px] font-bold text-[#2B3A8F]"
                      >
                        <span>{phrase}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setPhrases((prev) =>
                              prev.filter((p) => p !== phrase)
                            );
                            markDirty();
                          }}
                          aria-label={`Remove phrase ${phrase}`}
                          className="rounded-full p-0.5 hover:bg-[#2B3A8F]/10"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Step B: The steps */}
            <section className="space-y-5 rounded-3xl border-2 border-[#2B3A8F]/15 bg-white p-6 shadow-sm">
              <div className="space-y-1">
                <h3 className="text-[22px] font-extrabold text-[#2B3A8F]">
                  Step B: The steps
                </h3>
                <p className="text-[18px] font-semibold text-[#334155]">
                  Tap the mic and say the steps, one by one. Say the words on
                  the button, like &apos;Search&apos;.
                </p>
              </div>

              {/* Optional: let AI draft the steps (only when an LLM is configured) */}
              {llmAvailable && (
                <button
                  type="button"
                  disabled={aiDrafting || checking}
                  onClick={() => void handleDraftWithAI()}
                  className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#2B3A8F] via-[#5B3FA8] to-[#0E9F8E] px-5 py-3 text-[19px] font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
                >
                  <Sparkles className="h-6 w-6 text-[#FFD27A]" aria-hidden="true" />
                  <span>{aiDrafting ? "Drafting..." : "Draft steps with AI"}</span>
                </button>
              )}

              {isAiDraft && (
                <p
                  role="note"
                  className="flex items-start gap-2 rounded-2xl border-2 border-[#F28C28] bg-[#FFF1DC] px-4 py-3 text-[18px] font-extrabold text-[#7A3E00]"
                >
                  <Sparkles className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    AI draft - check every step on the real app before approving
                  </span>
                </p>
              )}

              {/* Bulk dictation box + Split into steps */}
              <div className="space-y-3 rounded-2xl border-2 border-[#F28C28]/40 bg-[#FFF8EE]/70 p-4">
                <label
                  htmlFor="teach-dictate-all"
                  className="block text-[18px] font-extrabold text-[#1A1F36]"
                >
                  Say or type all the steps
                </label>
                <textarea
                  id="teach-dictate-all"
                  rows={3}
                  value={dictatedBlock}
                  onChange={(e) => setDictatedBlock(e.target.value)}
                  placeholder="e.g. Open YouTube then tap Search apram tap Play"
                  className="w-full rounded-2xl border-2 border-[#2B3A8F]/20 bg-white p-3.5 text-[18px] text-[#1A1F36]"
                />
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void handleDictateInto("all")}
                    aria-label="Speak all steps"
                    className={`inline-flex min-h-[56px] items-center gap-2 rounded-2xl px-4 text-[18px] font-extrabold ${
                      listeningSlot === "all"
                        ? "bg-[#0E9F8E] text-[#062B27]"
                        : "bg-[#2B3A8F] text-white"
                    }`}
                  >
                    <Mic className="h-5 w-5" aria-hidden="true" />
                    <span>
                      {listeningSlot === "all" ? "Listening..." : "Speak steps"}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={checking}
                    onClick={() => void runCompile("split")}
                    className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-[#F28C28] px-5 text-[18px] font-extrabold text-[#1A1F36]"
                  >
                    <span>Split into steps</span>
                  </button>
                </div>
              </div>

              {/* Per-step editable boxes */}
              <div className="space-y-4">
                {stepRows.map((row, idx) => {
                  const rowProblems = stepProblemMap.get(idx) ?? [];
                  return (
                    <div
                      key={idx}
                      className={`space-y-3 rounded-2xl border-2 p-4 ${
                        rowProblems.length > 0
                          ? "border-[#D7263D] bg-[#FFF1F3]"
                          : "border-[#2B3A8F]/15 bg-[#FFF8EE]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`teach-step-${idx}`}
                          className="text-[18px] font-extrabold text-[#2B3A8F]"
                        >
                          Step {idx + 1}
                        </label>
                        {stepRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveStep(idx)}
                            aria-label={`Remove step ${idx + 1}`}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-[15px] font-bold text-[#D7263D] hover:bg-[#D7263D]/10"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <input
                          id={`teach-step-${idx}`}
                          type="text"
                          value={row.text}
                          onChange={(e) =>
                            handleStepTextChange(idx, e.target.value)
                          }
                          placeholder={`Describe step ${idx + 1} in ${LANGUAGE_DISPLAY[lang]}`}
                          className="min-h-[56px] flex-1 rounded-2xl border-2 border-[#2B3A8F]/20 bg-white px-4 text-[18px] font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() => void handleDictateInto(idx)}
                          aria-label={`Speak step ${idx + 1}`}
                          className={`inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl px-4 font-extrabold ${
                            listeningSlot === `step_${idx}`
                              ? "bg-[#0E9F8E] text-[#062B27]"
                              : "bg-[#2B3A8F] text-white"
                          }`}
                        >
                          <Mic className="h-5 w-5" aria-hidden="true" />
                          <span>Speak</span>
                        </button>
                      </div>

                      {/* Button words on the screen (editable chips) */}
                      <div className="space-y-2">
                        <p className="text-[15px] font-bold text-[#334155]">
                          Button words on the screen
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {row.targetWords.map((word, wIdx) => (
                            <span
                              key={`${word}-${wIdx}`}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#0E9F8E]/40 bg-white px-3 py-1 text-[16px] font-extrabold text-[#065E53]"
                            >
                              <span>{word}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveTargetWord(idx, wIdx)
                                }
                                aria-label={`Remove button word ${word}`}
                                className="rounded-full p-0.5 hover:bg-[#0E9F8E]/15"
                              >
                                <X className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </span>
                          ))}

                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              aria-label={`Add button word for step ${idx + 1}`}
                              value={row.targetDraft}
                              onChange={(e) =>
                                setStepRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, targetDraft: e.target.value }
                                      : r
                                  )
                                )
                              }
                              placeholder="Add button word"
                              className="min-h-[44px] w-40 rounded-xl border border-[#2B3A8F]/25 bg-white px-3 text-[16px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddTargetWord(idx)}
                              className="min-h-[44px] rounded-xl bg-[#0E9F8E]/20 px-3 text-[15px] font-extrabold text-[#065E53]"
                            >
                              Add
                            </button>
                          </div>
                        </div>
                      </div>

                      {rowProblems.length > 0 && (
                        <div
                          role="alert"
                          className="space-y-1 rounded-xl bg-[#D7263D] px-4 py-3 text-[16px] font-extrabold text-white"
                        >
                          {rowProblems.map((reason, pIdx) => (
                            <p
                              key={pIdx}
                              className="flex items-start gap-2"
                            >
                              <ShieldAlert
                                className="mt-0.5 h-5 w-5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{reason}</span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {stepRows.length < 8 && (
                <button
                  type="button"
                  onClick={handleAddStep}
                  className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#2B3A8F]/35 bg-[#FFF8EE] px-4 text-[18px] font-extrabold text-[#2B3A8F]"
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                  <span>Add step</span>
                </button>
              )}

              {llmAvailable && (
                <label className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-2xl border border-[#2B3A8F]/20 bg-[#FFF8EE]/70 px-4 py-2 text-[18px] font-bold text-[#2B3A8F]">
                  <input
                    type="checkbox"
                    checked={tidyWithAI}
                    onChange={(e) => {
                      setTidyWithAI(e.target.checked);
                      markDirty();
                    }}
                    className="h-5 w-5 accent-[#2B3A8F]"
                  />
                  <Sparkles className="h-5 w-5 text-[#F28C28]" aria-hidden="true" />
                  <span>Tidy up with AI</span>
                </label>
              )}

              {generalProblems.length > 0 && (
                <div
                  role="alert"
                  className="rounded-2xl bg-[#D7263D] p-4 text-[16px] font-extrabold text-white"
                >
                  {generalProblems.map((msg, idx) => (
                    <p key={idx}>{msg}</p>
                  ))}
                </div>
              )}

              {formError && (
                <p
                  role="alert"
                  className="rounded-2xl bg-[#D7263D]/10 px-4 py-3 text-[18px] font-extrabold text-[#D7263D]"
                >
                  {formError}
                </p>
              )}

              <button
                type="button"
                disabled={checking}
                onClick={() => void runCompile("steps")}
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-6 py-3 text-[20px] font-extrabold text-white shadow"
              >
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                <span>
                  {checking ? "Checking..." : "Check this guide"}
                </span>
              </button>
            </section>

            {/* Step C: Preview & Approve */}
            <section className="space-y-4 rounded-3xl border-2 border-[#0E9F8E]/30 bg-white p-6 shadow-sm">
              <h3 className="text-[22px] font-extrabold text-[#2B3A8F]">
                Step C: Preview &amp; send
              </h3>

              <div className="space-y-3">
                {stepRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5DAC5] bg-[#FFF8EE]/60 p-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[14px] font-extrabold text-[#2B3A8F] uppercase">
                        Step {idx + 1}
                      </p>
                      <p className="text-[18px] font-bold text-[#1A1F36]">
                        {row.text.trim() || "(empty)"}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!row.text.trim() || playingIdx === idx}
                      onClick={() => void handlePlayStep(idx)}
                      aria-label={`Play step ${idx + 1}`}
                      className="inline-flex min-h-[56px] shrink-0 items-center gap-2 rounded-2xl bg-[#0E9F8E] px-5 py-2 text-[18px] font-extrabold text-[#062B27] disabled:opacity-50"
                    >
                      <Volume2 className="h-5 w-5" aria-hidden="true" />
                      <span>{playingIdx === idx ? "Playing..." : "Play"}</span>
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={!canApprove || saving}
                onClick={() => void handleApprove()}
                className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-6 py-3 text-[20px] font-extrabold text-[#1A1F36] shadow-md transition hover:brightness-95 disabled:opacity-50"
              >
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                <span>
                  {saving
                    ? "Sending..."
                    : `Approve and send to ${elder.displayName}`}
                </span>
              </button>
              {/* Pinned to the bottom so it is visible wherever the family has scrolled */}
              <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[70] mx-auto max-w-md">
                <SlowActionNotice
                  busy={saving || checking || aiDrafting}
                  className="shadow-lg"
                />
              </div>
            </section>
          </>
        )}
      </div>
    </motion.div>
  );
}
