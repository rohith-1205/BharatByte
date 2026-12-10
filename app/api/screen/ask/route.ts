/**
 * POST /api/screen/ask
 * Answers a question about the visible OCR words on the elder's screen (never images).
 * Flow: same-origin + JSON checks -> IP rate limit (8/min) -> strict Zod validation ->
 * digit redaction + safety short-circuit -> optional LLM call (8s timeout) ->
 * server-side target_word grounding + reply safety check -> Cache-Control: no-store.
 */
import { z } from "zod";
import { callLlmJson, isLlmConfigured, LlmProviderError } from "@/lib/llm/provider";
import { redact } from "@/lib/redact";
import { checkSafety } from "@/lib/safety";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import { checkRateLimit, getClientIp } from "@/lib/security/rateLimit";

export const runtime = "nodejs";

const SCREEN_ASK_TIMEOUT_MS = 8000;
const SCREEN_ASK_RATE_LIMIT = 8;
const SCREEN_ASK_WINDOW_MS = 60_000;
const SAFE_FALLBACK_REPLY = "I can't help with this one. Please ask your family.";

// Grounded elder-assistant system prompt; returns only JSON with reply_text, target_word, cannot_help.
const SCREEN_ASK_SYSTEM_PROMPT =
  "You help an elderly Indian person use a phone app. You get their question and the list of words visible on their screen. Answer in the requested language (en, ta = simple Tamil, hi = simple Hindi) in at most 2 short, warm sentences. Keep English button names in quotes exactly as on screen. Name at most ONE button to tap next as target_word, copied exactly from the screen words, or null. Never ask for or mention OTP, PIN, password, CVV or bank details. Never tell them to install an app, share their screen, or send money to a person. If the screen is not enough to help, set cannot_help true and suggest asking family.\nReturn ONLY JSON: {reply_text, target_word, cannot_help}.";

// Strict schema rejects any unexpected fields (for example an "image" field).
const ScreenAskRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(200),
    screenWords: z.array(z.string().trim().min(1).max(40)).max(40),
    lang: z.enum(["en", "ta", "hi"]),
    appHint: z.string().trim().min(1).max(30).optional(),
  })
  .strict();

const ScreenAskOutputSchema = z.object({
  reply_text: z.string().trim().min(1).max(240),
  target_word: z.string().trim().min(1).max(60).nullable(),
  cannot_help: z.boolean(),
});

export async function POST(request: Request) {
  const originErr = requireSameOrigin(request);
  if (originErr) return originErr;

  const jsonErr = requireJson(request);
  if (jsonErr) return jsonErr;

  const ip = getClientIp(request);
  const limit = checkRateLimit(
    `screen-ask:${ip}`,
    SCREEN_ASK_RATE_LIMIT,
    SCREEN_ASK_WINDOW_MS
  );
  if (!limit.allowed) {
    return apiError(
      "rate_limited",
      "Please wait a minute and try again.",
      429
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return apiError("bad_request", "Invalid JSON body.", 400);
  }

  const parsedReq = ScreenAskRequestSchema.safeParse(rawBody);
  if (!parsedReq.success) {
    return apiError("bad_request", "Invalid screen question request.", 400);
  }

  // Re-redact user question and visible words before safety check or optional LLM call.
  const safeQuestion = redact(parsedReq.data.question).slice(0, 200);
  const safeWords = parsedReq.data.screenWords
    .map((word) => redact(word).trim().slice(0, 40))
    .filter((word) => word.length > 0)
    .slice(0, 40);
  const safeAppHint = parsedReq.data.appHint
    ? redact(parsedReq.data.appHint).slice(0, 30)
    : undefined;

  // Safety always runs deterministically in code before any AI call.
  const safety = checkSafety(`${safeQuestion} ${safeWords.join(" ")}`);
  if (safety.risky) {
    return json({ kind: "safety", reason: safety.reason }, 200);
  }

  if (!isLlmConfigured()) {
    return json({ error: "ai_unavailable" }, 501);
  }

  try {
    const rawReply = await callLlmJson({
      system: SCREEN_ASK_SYSTEM_PROMPT,
      user: JSON.stringify({
        question: safeQuestion,
        screenWords: safeWords,
        lang: parsedReq.data.lang,
        ...(safeAppHint ? { appHint: safeAppHint } : {}),
      }),
      maxTokens: 250,
      timeoutMs: SCREEN_ASK_TIMEOUT_MS,
    });

    const parsedReply = ScreenAskOutputSchema.safeParse(rawReply);
    if (!parsedReply.success) {
      return json(
        { error: "ai_unavailable", message: "AI help is not available right now." },
        502
      );
    }

    const safeReplyText = redact(parsedReply.data.reply_text).slice(0, 240);
    const replySafety = checkSafety(safeReplyText);
    if (replySafety.risky) {
      return json(
        {
          kind: "answer",
          reply_text: SAFE_FALLBACK_REPLY,
          target_word: null,
          cannot_help: true,
        },
        200
      );
    }

    // Server-side grounding: target_word must match one of the sent screenWords (case-insensitive).
    const requestedTarget = parsedReply.data.target_word;
    const groundedTarget = requestedTarget
      ? (safeWords.find(
          (word) => word.toLowerCase() === requestedTarget.toLowerCase()
        ) ?? null)
      : null;

    return json(
      {
        kind: "answer",
        reply_text: safeReplyText,
        target_word: groundedTarget,
        cannot_help: parsedReply.data.cannot_help,
      },
      200
    );
  } catch (err) {
    if (err instanceof LlmProviderError) {
      console.error(
        `[screen/ask] ${err.provider} failed (${err.status ?? "timeout"})`
      );
    } else {
      console.error("[screen/ask] request failed");
    }
    return json(
      { error: "ai_unavailable", message: "AI help is not available right now." },
      502
    );
  }
}
