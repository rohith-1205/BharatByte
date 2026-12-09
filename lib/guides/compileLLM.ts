/**
 * Optional LLM helpers for family-authored guides:
 *  - tidyGuideWithLLM: tidies steps the family already wrote.
 *  - draftStepsWithLLM: drafts up to 6 short steps from just app + task + language
 *    (the "Draft steps with AI" button). The family must still check and Approve.
 * Sends ONLY 4-8 digit redacted steps + language to the configured LLM provider
 * (Anthropic or Gemini) with an 8-second timeout, validates JSON with Zod,
 * and falls back cleanly to the deterministic rule-compiler draft on any failure.
 * Note: callers must always run guideLint() on the returned draft.
 */
import { z } from "zod";
import type { GuideStepV2, GuideV2 } from "@/lib/contracts/guide";
import { redact } from "@/lib/redact";
import type { Lang } from "@/lib/types";

const ANTHROPIC_MODEL = "claude-haiku-5-5";
const GEMINI_MODEL = "gemini-2.5-flash-lite";
const DEFAULT_TIDY_TIMEOUT_MS = 8000;

const TidyStepSchema = z.object({
  instruction_text: z.string().trim().min(1),
  simple_text: z.string().trim().min(1),
  target_words: z.array(z.string().trim().min(1)),
});

const TidyOutputSchema = z.object({
  steps: z.array(TidyStepSchema).min(1).max(8),
});

const SYSTEM_PROMPT = `You clean up phone-help steps written by an adult child for their elderly Indian parent.
Rules:
1. Keep the EXACT SAME language as specified (en = English, ta = Tamil/Tanglish, hi = Hindi/Hinglish). Do NOT translate into another language.
2. Keep each step short (1-2 simple sentences), warm, and clear.
3. For each step, provide target_words: exact English UI button labels visible on the screen (or [] if none).
4. Keep the same number of steps.
Return ONLY a JSON object: {"steps":[{"instruction_text":"...","simple_text":"...","target_words":["..."]}]}.`;

/** Reads the optional server-side LLM settings; null when AI is switched off. */
function readLlmConfig(): {
  apiKey: string;
  provider: "anthropic" | "gemini";
} | null {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const provider = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (!apiKey || (provider !== "anthropic" && provider !== "gemini")) {
    return null;
  }
  return { apiKey, provider };
}

/** True when an LLM provider and key are configured on the server. */
export function isLlmConfigured(): boolean {
  return readLlmConfig() !== null;
}

function parseModelJson(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const first = trimmed.indexOf("{");
    const last = trimmed.lastIndexOf("}");
    if (first !== -1 && last > first) {
      return JSON.parse(trimmed.slice(first, last + 1));
    }
    throw new Error("Invalid JSON from model");
  }
}

async function callAnthropic(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string,
  signal: AbortSignal
): Promise<unknown> {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: ANTHROPIC_MODEL,
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`Anthropic HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    content?: Array<{ text?: string }>;
  };
  const rawText = data.content?.find(
    (block) => typeof block.text === "string"
  )?.text;
  if (!rawText) {
    throw new Error("Empty Anthropic response");
  }
  return parseModelJson(rawText);
}

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string,
  signal: AbortSignal
): Promise<unknown> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "USER", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`Gemini HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Empty Gemini response");
  }
  return parseModelJson(rawText);
}

/**
 * Optionally tidies a rule-compiled draft with the configured LLM provider.
 * Always falls back to `ruleDraft` if keys are missing, the provider errors,
 * times out after 8 seconds, or returns invalid JSON.
 */
export async function tidyGuideWithLLM(
  ruleDraft: GuideV2,
  options?: { timeoutMs?: number }
): Promise<GuideV2> {
  const config = readLlmConfig();
  if (!config) {
    return ruleDraft;
  }
  const { apiKey, provider } = config;

  const lang: Lang = ruleDraft.languages[0] ?? "en";
  const redactedSteps = ruleDraft.steps.map((step) =>
    redact(step.instruction_text[lang] ?? "")
  );

  const userPrompt = JSON.stringify({
    language: lang,
    app: redact(ruleDraft.app_id),
    task: redact(ruleDraft.title[lang] ?? ""),
    steps: redactedSteps,
  });

  const controller = new AbortController();
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIDY_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const raw =
      provider === "anthropic"
        ? await callAnthropic(SYSTEM_PROMPT, userPrompt, apiKey, controller.signal)
        : await callGemini(SYSTEM_PROMPT, userPrompt, apiKey, controller.signal);

    const parsed = TidyOutputSchema.safeParse(raw);
    if (!parsed.success) {
      return ruleDraft;
    }

    const updatedSteps: GuideStepV2[] = parsed.data.steps.map((item, idx) => {
      const stepId = `step_${String(idx + 1).padStart(2, "0")}`;
      const nextStepId =
        idx < parsed.data.steps.length - 1
          ? `step_${String(idx + 2).padStart(2, "0")}`
          : null;
      const safeInstr = redact(item.instruction_text).trim();
      const safeSimple = redact(item.simple_text).trim();
      const safeTargets = item.target_words
        .map((w) => redact(w).trim())
        .filter((w) => w.length > 0 && !w.includes("[REDACTED]"));

      return {
        step_id: stepId,
        screen: "real_app",
        target: null,
        instruction_text: { [lang]: safeInstr },
        simple_text: { [lang]: safeSimple },
        expected_screen_keywords: [],
        completion_signal: "user_says_done",
        next_step: nextStepId,
        target_words: safeTargets,
      };
    });

    return {
      ...ruleDraft,
      steps: updatedSteps,
    };
  } catch {
    return ruleDraft;
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// "Draft steps with AI": app name + task title + language -> up to 6 steps.
// ---------------------------------------------------------------------------

/** Most steps an AI draft may contain. */
export const AI_DRAFT_MAX_STEPS = 6;

const DraftOutputSchema = z.object({
  steps: z
    .array(
      z.object({
        text: z.string().trim().min(1),
        target_words: z.array(z.string().trim().min(1)).default([]),
      })
    )
    .min(1),
});

const DRAFT_SYSTEM_PROMPT = `You draft phone-help steps that an adult child will CHECK before sending them to their elderly Indian parent.
Rules:
1. Write in the EXACT language given (en = English, ta = Tamil, hi = Hindi). Do NOT use another language.
2. Write at most ${AI_DRAFT_MAX_STEPS} steps. Each step is one short, warm sentence an elder can follow.
3. For each step give target_words: the exact English button labels to tap on that screen (at least one).
4. NEVER ask for an OTP, PIN, password, card number, payment, phone number, web link, or screen-sharing app.
Return ONLY JSON: {"steps":[{"text":"...","target_words":["..."]}]}.`;

export interface AiDraftStep {
  text: string;
  targetWords: string[];
}

/**
 * Asks the configured LLM to draft steps for a task. Returns null when AI is
 * not configured, times out (8s), errors, or returns invalid JSON.
 * Everything is digit-redacted; callers must still run guideLint().
 */
export async function draftStepsWithLLM(
  input: { app: string; task: string; language: Lang },
  options?: { timeoutMs?: number }
): Promise<AiDraftStep[] | null> {
  const config = readLlmConfig();
  if (!config) return null;

  const userPrompt = JSON.stringify({
    language: input.language,
    app: redact(input.app),
    task: redact(input.task),
  });

  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    options?.timeoutMs ?? DEFAULT_TIDY_TIMEOUT_MS
  );

  try {
    const raw =
      config.provider === "anthropic"
        ? await callAnthropic(DRAFT_SYSTEM_PROMPT, userPrompt, config.apiKey, controller.signal)
        : await callGemini(DRAFT_SYSTEM_PROMPT, userPrompt, config.apiKey, controller.signal);

    const parsed = DraftOutputSchema.safeParse(raw);
    if (!parsed.success) return null;

    return parsed.data.steps.slice(0, AI_DRAFT_MAX_STEPS).map((step) => ({
      text: redact(step.text).trim(),
      targetWords: step.target_words
        .map((word) => redact(word).trim())
        .filter((word) => word.length > 0 && !word.includes("[REDACTED]")),
    }));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
