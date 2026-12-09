/**
 * Pure deterministic rule compiler for "Teach it once" family guides.
 * Splits dictated steps, redacts 4-8 digit numbers, extracts button target_words,
 * and constructs a Guide v2 draft with zero API keys or LLM calls.
 */
import crypto from "node:crypto";
import type { GuideStepV2, GuideV2 } from "@/lib/contracts/guide";
import { redact } from "@/lib/redact";
import type { Lang } from "@/lib/types";

export interface CompileRulesInput {
  elderId: string;
  familyId?: string;
  guideId?: string;
  language: Lang;
  app: string;
  task: string;
  steps?: string[];
  dictatedText?: string;
  phrases?: string[];
}

const NON_TARGET_LEAD_WORDS = new Set([
  "Open",
  "Tap",
  "Click",
  "Press",
  "Select",
  "Choose",
  "Type",
  "Enter",
  "Wait",
  "Check",
  "Look",
  "Scroll",
  "Find",
  "See",
  "Go",
  "Hit",
  "Use",
  "Please",
  "Now",
  "Then",
  "Next",
  "After",
  "Step",
  "On",
  "In",
  "At",
  "The",
  "To",
  "For",
  "From",
  "And",
  "Or",
  "You",
  "Your",
  "It",
  "This",
  "That",
  "If",
  "When",
  "Just",
  "First",
  "Second",
  "Third",
  "I",
  "We",
  "Here",
  "There",
]);

/**
 * Splits a block of dictated or pasted instructions on newlines, numbered list markers
 * ("1.", "2)"), and multilingual transition connectors (then/next/after that,
 * apram/appuram/piragu/அப்புறம்/பிறகு, phir/uske baad/फिर/उसके बाद).
 */
export function splitSteps(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, "\n");
  // Insert newline breaks before inline numbered items like "1. foo 2) bar".
  const withNumberBreaks = normalized.replace(
    /(?:^|\s)\d+[.)]\s+/g,
    "\n"
  );

  const lines = withNumberBreaks.split(/\n+/);
  const connectorRegex =
    /(?:,\s*|\s+)(?:\b(?:after\s+that|then|next|appuram|apram|piragu|uske\s+baad|phir)\b|(?:அப்புறம்|பிறகு|उसके\s+बाद|फिर)(?=\s|$))/giu;

  const result: string[] = [];
  for (const line of lines) {
    const parts = line.split(connectorRegex);
    for (const part of parts) {
      const cleaned = part.replace(/^[,;\s]+|[,;\s]+$/g, "").trim();
      if (cleaned.length > 0) {
        result.push(cleaned);
      }
    }
  }
  return result;
}

/**
 * Extracts likely on-screen button labels from a redacted step:
 * 1) quoted phrases ('Add address', "Search"), and
 * 2) capitalized Latin UI tokens (stripping Tanglish/Hinglish suffixes like Search-a -> Search).
 */
export function extractTargetWords(redactedStep: string): string[] {
  const targets: string[] = [];
  const seen = new Set<string>();

  const addTarget = (candidate: string) => {
    const trimmed = candidate.trim();
    if (
      !trimmed ||
      trimmed.includes("[REDACTED]") ||
      /^\d+$/.test(trimmed) ||
      trimmed.length < 2
    ) {
      return;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      targets.push(trimmed);
    }
  };

  // 1. Quoted phrases are explicit button labels.
  const quoteRegex = /"([^"]+)"|'([^']+)'/g;
  for (const match of redactedStep.matchAll(quoteRegex)) {
    const phrase = match[1] ?? match[2] ?? "";
    addTarget(phrase);
  }

  // 2. Capitalized Latin tokens outside "[REDACTED]" (strip Tanglish/Hinglish suffixes).
  const withoutRedacted = redactedStep.replace(/\[REDACTED\]/g, " ");
  const rawTokens = withoutRedacted.split(/\s+/);
  for (const rawToken of rawTokens) {
    const strippedPunct = rawToken.replace(/^[^\w]+|[^\w]+$/g, "");
    if (!strippedPunct) continue;

    // Split possessive/case suffixes such as "Search-a", "Settings-ku", "Chat's".
    const base = strippedPunct
      .replace(/'s$/i, "")
      .replace(/-(?:a|ai|ku|la|oda|ka|ke|ki|ko|par|pe|se|me|nu)$/i, "");

    if (/^[A-Z][A-Za-z0-9+]*$/.test(base) && !NON_TARGET_LEAD_WORDS.has(base)) {
      addTarget(base);
    }
  }

  return targets;
}

function slugifyAppId(app: string): string {
  const slug = app
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug || "custom_app";
}

function formatStepId(index: number): string {
  return `step_${String(index + 1).padStart(2, "0")}`;
}

/**
 * Compiles a TeachRequest (or dictated text) into a Guide v2 draft using deterministic rules.
 */
export function compileGuideFromRules(input: CompileRulesInput): GuideV2 {
  const safeApp = redact(input.app).trim();
  const safeTask = redact(input.task).trim();

  const rawSteps =
    input.steps && input.steps.length > 0
      ? input.steps
      : input.dictatedText
        ? splitSteps(input.dictatedText)
        : [];

  const cleanSteps = rawSteps
    .map((step) => redact(step).trim())
    .filter((step) => step.length > 0);

  const builtSteps: GuideStepV2[] = cleanSteps.map((safeStep, idx) => ({
    step_id: formatStepId(idx),
    screen: "real_app",
    target: null,
    instruction_text: { [input.language]: safeStep },
    simple_text: { [input.language]: safeStep },
    expected_screen_keywords: [],
    completion_signal: "user_says_done",
    next_step: idx < cleanSteps.length - 1 ? formatStepId(idx + 1) : null,
    target_words: extractTargetWords(safeStep),
  }));

  const candidatePhrases = [
    safeTask,
    safeApp,
    safeApp && safeTask ? `${safeApp} ${safeTask}` : "",
    ...(input.phrases ?? []).map((phrase) => redact(phrase).trim()),
  ];

  const startPhrases: string[] = [];
  const seenPhrases = new Set<string>();
  for (const phrase of candidatePhrases) {
    if (!phrase) continue;
    const normalized = phrase.toLowerCase();
    if (!seenPhrases.has(normalized)) {
      seenPhrases.add(normalized);
      startPhrases.push(phrase);
      if (startPhrases.length >= 8) break;
    }
  }

  const guide: GuideV2 = {
    app_id: slugifyAppId(safeApp),
    guide_id: input.guideId || `fam_${crypto.randomUUID()}`,
    guide_version: "1",
    source: "family",
    languages: [input.language],
    elder_id: input.elderId,
    ...(input.familyId ? { family_id: input.familyId } : {}),
    title: { [input.language]: safeTask },
    start_phrases: startPhrases,
    steps: builtSteps,
  };

  return guide;
}
