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
import {
  acquireInFlightSlot,
  checkSharedNetworkRateLimit,
} from "@/lib/security/rateLimit";
import type { Lang } from "@/lib/types";

export const runtime = "nodejs";

const SCREEN_ASK_TIMEOUT_MS = 8000;
const SCREEN_ASK_MAX_TOKENS = 800; // Room for Tamil/Hindi JSON without cutting off mid-reply.
const SCREEN_ASK_MAX_DISPLAY_CHARS = 320;
const SCREEN_ASK_RATE_LIMIT = 8;
const SCREEN_ASK_IP_AGGREGATE_LIMIT = 240; // ~30 devices on shared venue Wi-Fi
const SCREEN_ASK_WINDOW_MS = 60_000;
const SAFE_FALLBACK_REPLY = "I can't help with this one. Please ask your family.";

// Grounded elder-assistant system prompt; returns only JSON with reply_text, reply_lang, target_text, cannot_help.
const SCREEN_ASK_SYSTEM_PROMPT =
  "You help an elderly Indian person use a phone app. Answer in at most 2 short, warm sentences. Keep reply_text under 200 characters. Use simple, everyday words. " +
  "Reply in the language the question is written or spoken in. If it is Tamil written in English letters (Tanglish), reply in Tamil script. If it is Hindi in English letters (Hinglish), reply in Hindi (Devanagari). Keep on-screen button names in English inside quotes, e.g. '+ Add Items' பட்டனைத் தட்டுங்கள். " +
  "You get the lines of text on the screen, each with its zone (top, middle, bottom). Find the ONE button that does what they asked. Buttons are usually short lines; payment and checkout buttons are usually at the bottom. Say where it is in simple words ('the green button at the bottom that says \"Pay ₹205\"'). Lines like 'quantity: − 1 +' are quantity buttons: tell them to tap + to add one more or − to remove one. 'Customize' changes an item's options. '[address hidden]' is the delivery address. Only say you cannot see it if no line fits. If the person asks how to leave or close BharatByte's help, reply that they can tap 'Close' at the top, set target_text null. " +
  "Copy target_text from ONE line on the screen (either the whole line or a part of it, like \"Pay ₹205\" or \"Add Items\"), or null. Never ask for or mention OTP, PIN, password, CVV or bank details. Never tell them to install an app, share their screen, or send money to a person. If unsafe or the screen is not enough to help, set cannot_help true and suggest asking family.\n" +
  "Return ONLY JSON: {reply_text, reply_lang, target_text, cannot_help} where reply_lang is \"en\", \"ta\", or \"hi\".";

/** Derives actual reply script language so Tamil/Devanagari replies always speak in native voice. */
function detectReplyScriptLang(text: string, modelLang: Lang): Lang {
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  return modelLang;
}

/** True when a non-English request got a reply missing the expected native script. */
function needsLanguageScriptRetry(text: string, lang: Lang): boolean {
  if (lang === "ta") return !/[\u0B80-\u0BFF]/.test(text);
  if (lang === "hi") return !/[\u0900-\u097F]/.test(text);
  return false;
}

const ScreenLineInputSchema = z
  .object({
    text: z.string().trim().min(1).max(60),
    zone: z.enum(["top", "middle", "bottom"]),
  })
  .strict();

// Strict schema rejects any unexpected fields (for example an "image" or "screenWords" field).
const ScreenAskRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(200),
    screenLines: z.array(ScreenLineInputSchema).max(60),
    lang: z.enum(["en", "ta", "hi"]),
    appHint: z.string().trim().min(1).max(30).optional(),
  })
  .strict();

const ScreenAskOutputSchema = z.object({
  // Allow up to 800 chars from the model, then trim cleanly to 320 chars after safety checks.
  reply_text: z.string().trim().min(1).max(800),
  reply_lang: z.enum(["en", "ta", "hi"]).optional(),
  target_text: z.string().trim().min(1).max(60).nullable(),
  cannot_help: z.boolean(),
});

/**
 * Keeps target_text only when it is a case-insensitive substring of one sent line
 * (preserving the line's exact casing), otherwise returns null.
 */
function groundTargetText(
  requestedTarget: string | null,
  safeLines: readonly { text: string }[]
): string | null {
  if (!requestedTarget) return null;
  const needle = requestedTarget.trim();
  if (!needle) return null;
  const needleLower = needle.toLowerCase();

  for (const line of safeLines) {
    const idx = line.text.toLowerCase().indexOf(needleLower);
    if (idx !== -1) {
      const slice = line.text.slice(idx, idx + needle.length);
      return slice.toLowerCase() === needleLower ? slice : needle;
    }
  }
  return null;
}

/**
 * Shortens a reply to at most maxLen characters without breaking words:
 * prefers cutting after the last sentence end (. ? ! । ॥) before maxLen,
 * or else at the last space before maxLen with an ellipsis ("…").
 */
function shortenReply(
  text: string,
  maxLen = SCREEN_ASK_MAX_DISPLAY_CHARS
): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;

  const head = clean.slice(0, maxLen);
  let lastSentenceEnd = -1;
  for (let i = 0; i < head.length; i += 1) {
    const ch = head[i];
    if (ch === "." || ch === "?" || ch === "!" || ch === "।" || ch === "॥") {
      lastSentenceEnd = i;
    }
  }
  if (lastSentenceEnd > 0) {
    return head.slice(0, lastSentenceEnd + 1).trimEnd();
  }

  // Reserve 1 char for the trailing ellipsis so the final result stays <= maxLen.
  const lastSpace = clean.lastIndexOf(" ", maxLen - 1);
  if (lastSpace > 0) {
    return `${clean.slice(0, lastSpace).trimEnd()}…`;
  }

  return `${clean.slice(0, Math.max(1, maxLen - 1))}…`;
}

export async function POST(request: Request) {
  const originErr = requireSameOrigin(request);
  if (originErr) return originErr;

  const jsonErr = requireJson(request);
  if (jsonErr) return jsonErr;

  // Two-tier rate limit: per-device/session primary key + high aggregate per-IP cap (~30 venue devices).
  const limit = checkSharedNetworkRateLimit(
    request,
    "screen-ask",
    SCREEN_ASK_RATE_LIMIT,
    SCREEN_ASK_WINDOW_MS,
    SCREEN_ASK_IP_AGGREGATE_LIMIT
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

  // Re-redact user question and visible lines before safety check or optional LLM call.
  const safeQuestion = redact(parsedReq.data.question).slice(0, 200);
  const safeLines = parsedReq.data.screenLines
    .map((line) => ({
      text: redact(line.text).replace(/\s+/g, " ").trim().slice(0, 60),
      zone: line.zone,
    }))
    .filter((line) => line.text.length > 0)
    .slice(0, 60);
  const safeAppHint = parsedReq.data.appHint
    ? redact(parsedReq.data.appHint).slice(0, 30)
    : undefined;

  // Safety always runs deterministically in code before any AI call.
  const safety = checkSafety(
    `${safeQuestion} ${safeLines.map((line) => line.text).join(" ")}`
  );
  if (safety.risky) {
    return json({ kind: "safety", reason: safety.reason }, 200);
  }

  if (!isLlmConfigured()) {
    return json({ error: "ai_unavailable" }, 501);
  }

  // Cap concurrent LLM work per function instance so bursts degrade gracefully without hanging.
  const releaseSlot = acquireInFlightSlot("llm-expensive");
  if (!releaseSlot) {
    return apiError("rate_limited", "Busy, please try again.", 429);
  }

  const deadlineMs = Date.now() + SCREEN_ASK_TIMEOUT_MS;
  const userPayloadJson = JSON.stringify({
    question: safeQuestion,
    lines: safeLines.map((line) => `${line.zone}: ${line.text}`),
    lang: parsedReq.data.lang,
    ...(safeAppHint ? { appHint: safeAppHint } : {}),
  });

  try {
    const rawReply = await callLlmJson({
      system: SCREEN_ASK_SYSTEM_PROMPT,
      user: userPayloadJson,
      maxTokens: SCREEN_ASK_MAX_TOKENS,
      timeoutMs: SCREEN_ASK_TIMEOUT_MS,
    });

    const parsedReply = ScreenAskOutputSchema.safeParse(rawReply);
    if (!parsedReply.success) {
      // Log only the failure reason code (never the user question, screen words, or reply text).
      console.error("[screen/ask] fail: schema_invalid");
      return json(
        { error: "ai_unavailable", message: "AI help is not available right now." },
        502
      );
    }

    let chosenReply = parsedReply.data;
    const safeInitialReply = redact(chosenReply.reply_text);
    const initialSafety = checkSafety(safeInitialReply);
    if (initialSafety.risky) {
      return json(
        {
          kind: "answer",
          reply_text: SAFE_FALLBACK_REPLY,
          reply_lang: "en",
          target_text: null,
          cannot_help: true,
        },
        200
      );
    }

    // Safety net: if the model replied in English for a Tamil/Hindi request (or returned
    // reply_lang ta/hi without script), retry ONCE within the 8s budget.
    const expectedLang: Lang =
      parsedReq.data.lang !== "en"
        ? parsedReq.data.lang
        : chosenReply.reply_lang ?? "en";
    if (needsLanguageScriptRetry(safeInitialReply, expectedLang)) {
      const remainingMs = deadlineMs - Date.now();
      if (remainingMs > 200) {
        const languageWord = expectedLang === "ta" ? "Tamil" : "Hindi";
        try {
          const retryRaw = await callLlmJson({
            system: `${SCREEN_ASK_SYSTEM_PROMPT} Your reply must be in ${languageWord}.`,
            user: userPayloadJson,
            maxTokens: SCREEN_ASK_MAX_TOKENS,
            timeoutMs: remainingMs,
          });
          const retryParsed = ScreenAskOutputSchema.safeParse(retryRaw);
          if (retryParsed.success) {
            const retrySafe = redact(retryParsed.data.reply_text);
            if (checkSafety(retrySafe).risky) {
              return json(
                {
                  kind: "answer",
                  reply_text: SAFE_FALLBACK_REPLY,
                  reply_lang: "en",
                  target_text: null,
                  cannot_help: true,
                },
                200
              );
            }
            chosenReply = retryParsed.data;
          }
        } catch {
          // Keep the validated English reply rather than failing the request.
        }
      }
    }

    const displayReply = shortenReply(
      redact(chosenReply.reply_text),
      SCREEN_ASK_MAX_DISPLAY_CHARS
    );
    const resolvedReplyLang = detectReplyScriptLang(
      displayReply,
      chosenReply.reply_lang ?? "en"
    );

    // Server-side grounding: target_text must be a substring of one sent line (case-insensitive).
    const groundedTarget = groundTargetText(
      chosenReply.target_text,
      safeLines
    );

    return json(
      {
        kind: "answer",
        reply_text: displayReply,
        reply_lang: resolvedReplyLang,
        target_text: groundedTarget,
        cannot_help: chosenReply.cannot_help,
      },
      200
    );
  } catch (err) {
    if (err instanceof LlmProviderError) {
      console.error(`[screen/ask] fail: ${err.code}`);
    } else {
      console.error("[screen/ask] fail: error");
    }
    return json(
      { error: "ai_unavailable", message: "AI help is not available right now." },
      502
    );
  } finally {
    releaseSlot();
  }
}
