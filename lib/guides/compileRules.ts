/**
 * Pure deterministic rule compiler for "Teach it once" family guides.
 * Splits dictated steps, redacts 4-8 digit numbers, infers button target_words,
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

const NON_TARGET_WORDS = new Set([
  "open",
  "tap",
  "press",
  "click",
  "touch",
  "type",
  "enter",
  "select",
  "choose",
  "scroll",
  "swipe",
  "go",
  "back",
  "the",
  "a",
  "an",
  "app",
  "button",
  "screen",
  "then",
  "next",
  "after",
  "step",
  "on",
  "in",
  "at",
  "to",
  "for",
  "from",
  "and",
  "or",
  "you",
  "your",
  "it",
  "this",
  "that",
  "if",
  "when",
  "just",
  "first",
  "second",
  "third",
  "here",
  "there",
  "now",
  "please",
  "wait",
  "check",
  "look",
  "find",
  "see",
  "hit",
  "use",
  "i",
  "we",
  "icon",
  "page",
  "pannunga",
  "pannu",
  "panni",
  "thodunga",
  "thodu",
  "azhuthunga",
  "ezhudhunga",
  "paaru",
  "paarunga",
  "sollu",
  "sollunga",
  "podu",
  "podunga",
  "apram",
  "appuram",
  "piragu",
  "karo",
  "kariye",
  "dabao",
  "dabaiye",
  "kholo",
  "kholiye",
  "likho",
  "chuno",
  "dekho",
  "batao",
  "dalo",
  "phir",
  "mudhalil",
  "neenga",
  "virumbura",
]);

/**
 * Splits a block of dictated or pasted instructions on newlines, numbered list markers
 * ("1.", "2)"), sentence punctuation (comma, full stop, semicolon, "!", "?", Hindi "।"),
 * and multilingual transition connectors (then/next/after that,
 * apram/appuram/piragu/அப்புறம்/பிறகு, phir/uske baad/फिर/उसके बाद).
 */
export function splitSteps(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, "\n");
  // Insert newline breaks before inline numbered items like "1. foo 2) bar".
  const withNumberBreaks = normalized.replace(
    /(?:^|\s)\d+[.)]\s+/g,
    "\n"
  );

  // Every comma or full stop (followed by a space or the end) also starts a new step,
  // so "Open Zomato, search the restaurant. Add to cart" becomes three steps.
  const withPunctuationBreaks = withNumberBreaks.replace(/[.,;!?।]+(?=\s|$)/gu, "\n");

  const lines = withPunctuationBreaks.split(/\n+/);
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
 * 1) quoted phrases ('Add address', "Back") are always kept, and
 * 2) capitalized Latin UI tokens and labels before actions (stripping Tanglish/Hinglish suffixes),
 *    ignoring action verbs/fillers and restricting appName suggestions to step 1 only.
 */
export function extractTargetWords(
  redactedStep: string,
  options?: { appName?: string; stepIndex?: number }
): string[] {
  const targets: string[] = [];
  const seen = new Set<string>();
  const normalizedApp = options?.appName?.trim().toLowerCase() ?? "";
  const isFirstStep = (options?.stepIndex ?? 0) === 0;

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

  // 1. Quoted phrases are explicit button labels (allowed even for words like 'Back').
  const quoteRegex = /"([^"]+)"|'([^']+)'/g;
  for (const match of redactedStep.matchAll(quoteRegex)) {
    const phrase = match[1] ?? match[2] ?? "";
    addTarget(phrase);
  }

  // 2. In Tanglish/Hinglish, the screen label often comes before the action:
  // "flight-ai select pannunga". Keep that label without requiring a separate field.
  const labelBeforeAction =
    /\b([\p{L}\p{N}]{2,30})(?:-(?:a|ai|ku|la|oda|ka|ke|ki|ko|par|pe|se|me|nu))?\s+(?:tap|press|click|touch|select|choose|open)\b/giu;
  for (const match of redactedStep.matchAll(labelBeforeAction)) {
    const label = match[1] ?? "";
    if (!NON_TARGET_WORDS.has(label.toLowerCase())) addTarget(label);
  }

  // 3. Capitalized Latin tokens outside "[REDACTED]" (strip Tanglish/Hinglish suffixes).
  const withoutRedacted = redactedStep.replace(/\[REDACTED\]/g, " ");
  const rawTokens = withoutRedacted.split(/\s+/);
  for (const rawToken of rawTokens) {
    const strippedPunct = rawToken.replace(/^[^\w]+|[^\w]+$/g, "");
    if (!strippedPunct) continue;

    // Split possessive/case suffixes such as "Search-a", "Settings-ku", "Chat's".
    const base = strippedPunct
      .replace(/'s$/i, "")
      .replace(/-(?:a|ai|ku|la|oda|ka|ke|ki|ko|par|pe|se|me|nu)$/i, "");

    const lowerBase = base.toLowerCase();
    if (NON_TARGET_WORDS.has(lowerBase)) continue;
    if (normalizedApp && lowerBase === normalizedApp && !isFirstStep) {
      continue;
    }

    if (/^[A-Z][A-Za-z0-9+]*$/.test(base)) {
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
    target_words: extractTargetWords(safeStep, {
      appName: safeApp,
      stepIndex: idx,
    }),
  }));

  // Include both the full task and cleaned phrasing (stripping "On <App>:" / "?")
  // so teach requests like "On Swiggy: How to make payment?" match natural voice queries too.
  const cleanTaskPhrase = safeTask
    .replace(/^on\s+[^:]{1,30}:\s*/i, "")
    .replace(/\?+$/, "")
    .trim();
  const candidatePhrases = [
    safeTask,
    cleanTaskPhrase,
    safeApp,
    safeApp && cleanTaskPhrase ? `${safeApp} ${cleanTaskPhrase}` : "",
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
