/**
 * POST /api/interpret
 * Optional LLM classification fallback (Anthropic claude-haiku-5-5 or Gemini gemini-2.5-flash-lite).
 * Receives already-redacted text (and re-redacts defensively), requests structured JSON output
 * with a 5-second timeout, validates output with Zod, and rejects unknown guide_id/step_id values.
 * Returns 501 { error: "key not set" } when LLM_API_KEY is missing.
 */
import { NextResponse } from "next/server";
import { getGuideById, getStep } from "@/lib/guides";
import {
  InterpretOutputSchema,
  type InterpretOutput,
  type InterpretRequestPayload,
} from "@/lib/interpretSchema";
import { redact } from "@/lib/redact";
import {
  acquireInFlightSlot,
  checkSharedNetworkRateLimit,
} from "@/lib/security/rateLimit";

const SYSTEM_PROMPT = `You label what an elderly Indian user said to a phone-help assistant. They may speak English, Tamil, Hindi or a mix, informally. Return JSON only. Never write instructions or advice.
You get: the utterance, the active guide, the current step's instruction, and every guide's title, start_phrases and steps.
Decide in this order:
1. User wants to quit, stop, cancel, go home, or leave the task -> intent=command, command=exit.
2. User wants a different task than the active one (e.g. 'change address in Swiggy' during Uber) -> intent=start_task, guide_id=that guide.
3. User says the current step is finished, OR describes the RESULT the current step asked for (e.g. step 'Open the chat of the person' + user 'chat is open'; step 'You are calling now' + user 'I ended the call' / 'they picked up'; step 'Tap Where to?' + user names a destination like 'I want to go to Lakshmi Mills') -> intent=command, command=done.
4. User describes what is on screen and it matches a step's screen -> intent=describe_screen, matched_step_id.
5. User asks to hear again -> command=repeat. Doesn't understand -> simplify. Wants previous step -> back. Says they are stuck/can't find it -> stuck. Asks for family/help -> help.
6. Idle and asks for a task -> start_task ONLY if one guide does EXACTLY that task in that app (same goal, e.g. booking a cab/auto/ride for uber_book_ride). Similar words are not enough: ordering food, booking a table, train/movie/doctor tickets, paying bills are NOT booking a ride. If no guide does exactly that task -> intent=other.
7. Otherwise intent=other.
Set confidence 0.8-1.0 when clear, 0.6-0.8 when likely, below 0.6 when guessing.

Examples:
- utterance: "Go back to home page", currentStepInstruction: "Tap 'Add address'..." -> {"intent":"command","guide_id":null,"command":"exit","matched_step_id":null,"confidence":0.95}
- utterance: "I wanna change address in Swiggy", activeGuideId: "uber_book_ride" -> {"intent":"start_task","guide_id":"swiggy_change_address","command":null,"matched_step_id":null,"confidence":0.95}
- utterance: "Chat is open, what now?", currentStepInstruction: "Open the chat of the person you want to call..." -> {"intent":"command","guide_id":null,"command":"done","matched_step_id":null,"confidence":0.92}
- utterance: "I want to go to Lakshmi Mills", currentStepInstruction: "Tap 'Where to?' on the screen." -> {"intent":"command","guide_id":null,"command":"done","matched_step_id":null,"confidence":0.85}
- utterance: "I see Home, Work and Add address", activeGuideId: "swiggy_change_address" -> {"intent":"describe_screen","guide_id":"swiggy_change_address","command":null,"matched_step_id":"step_02","confidence":0.9}
- utterance: "samajh nahi aa raha", activeGuideId: "uber_book_ride" -> {"intent":"command","guide_id":null,"command":"simplify","matched_step_id":null,"confidence":0.92}
- utterance: "எப்படி food book செய்வது?", activeGuideId: null -> {"intent":"other","guide_id":null,"command":null,"matched_step_id":null,"confidence":0.95}
- utterance: "how to book a train ticket", activeGuideId: null -> {"intent":"other","guide_id":null,"command":null,"matched_step_id":null,"confidence":0.95}
- utterance: "movie ticket kaise book kare", activeGuideId: null -> {"intent":"other","guide_id":null,"command":null,"matched_step_id":null,"confidence":0.95}
- utterance: "Swiggy la saapadu order pannanum", activeGuideId: null -> {"intent":"other","guide_id":null,"command":null,"matched_step_id":null,"confidence":0.95}
- utterance: "auto book pannanum", activeGuideId: null -> {"intent":"start_task","guide_id":"uber_book_ride","command":null,"matched_step_id":null,"confidence":0.95}
- utterance: "Rajan-ukku WhatsApp video call", activeGuideId: null -> {"intent":"start_task","guide_id":"whatsapp_video_call","command":null,"matched_step_id":null,"confidence":0.95}`;

const OUTPUT_KEYS_HINT =
  'Return ONLY a JSON object with keys: intent ("start_task"|"command"|"describe_screen"|"other"), guide_id (string or null), command ("done"|"repeat"|"simplify"|"back"|"stuck"|"help"|"exit" or null), matched_step_id (string or null), confidence (number 0-1).';

const FULL_SYSTEM_PROMPT = `${SYSTEM_PROMPT}\n${OUTPUT_KEYS_HINT}`;

const NULLABLE_STRING = { anyOf: [{ type: "string" }, { type: "null" }] };

const MAX_INTERPRET_TEXT_CHARS = 500;
const INTERPRET_TIMEOUT_MS = 5000;
const ANTHROPIC_MODEL = "claude-haiku-5-5";
const GEMINI_MODEL = "gemini-2.5-flash-lite";

class UpstreamError extends Error {
  constructor(
    readonly provider: string,
    readonly status: number,
    readonly detail: string
  ) {
    super(`${provider} failed with status ${status}`);
  }
}

/**
 * Parses JSON directly, or extracts the object between the first "{" and last "}"
 * so ```json markdown fences do not break parsing.
 */
function parseModelJson(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const firstBrace = trimmed.indexOf("{");
    const lastBrace = trimmed.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Invalid JSON from model");
  }
}

function buildUserPrompt(payload: InterpretRequestPayload): string {
  return JSON.stringify({
    utterance: redact(payload.text),
    lang: payload.lang,
    activeGuideId: payload.activeGuideId,
    currentStepId: payload.currentStepId,
    currentStepInstruction: payload.currentStepInstruction ?? null,
    guides: payload.guides,
  });
}

async function callAnthropic(
  userPrompt: string,
  apiKey: string,
  signal: AbortSignal,
  useStructuredOutput = true
): Promise<unknown> {
  const payload: Record<string, unknown> = {
    model: ANTHROPIC_MODEL,
    max_tokens: 256,
    system: FULL_SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt }],
  };

  if (useStructuredOutput) {
    payload.output_config = {
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            intent: {
              type: "string",
              enum: ["start_task", "command", "describe_screen", "other"],
            },
            guide_id: NULLABLE_STRING,
            command: NULLABLE_STRING,
            matched_step_id: NULLABLE_STRING,
            confidence: { type: "number" },
          },
          required: [
            "intent",
            "guide_id",
            "command",
            "matched_step_id",
            "confidence",
          ],
          additionalProperties: false,
        },
      },
    };
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new UpstreamError("anthropic", response.status, detail);
  }

  const data = (await response.json()) as {
    content?: Array<{ text?: string }>;
  };
  const rawJson = data.content?.find((block) => typeof block.text === "string")?.text;
  if (!rawJson) {
    throw new Error("Empty Anthropic response");
  }
  return parseModelJson(rawJson);
}

async function callGemini(
  userPrompt: string,
  apiKey: string,
  signal: AbortSignal,
  useStructuredOutput = true
): Promise<unknown> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const generationConfig: Record<string, unknown> = {
    temperature: 0,
    responseMimeType: "application/json",
  };

  if (useStructuredOutput) {
    generationConfig.responseSchema = {
      type: "OBJECT",
      properties: {
        intent: {
          type: "STRING",
          enum: ["start_task", "command", "describe_screen", "other"],
        },
        guide_id: { type: "STRING", nullable: true },
        command: { type: "STRING", nullable: true },
        matched_step_id: { type: "STRING", nullable: true },
        confidence: { type: "NUMBER" },
      },
      required: [
        "intent",
        "guide_id",
        "command",
        "matched_step_id",
        "confidence",
      ],
    };
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: FULL_SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: "USER",
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig,
    }),
    signal,
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new UpstreamError("gemini", response.status, detail);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) {
    throw new Error("Empty Gemini response");
  }
  return parseModelJson(rawJson);
}

/**
 * Calls the configured LLM provider with structured output, retrying once
 * without structured schema if the provider rejects the schema with HTTP 400.
 */
async function callProvider(
  provider: "anthropic" | "gemini",
  userPrompt: string,
  apiKey: string,
  signal: AbortSignal
): Promise<unknown> {
  const fn = provider === "anthropic" ? callAnthropic : callGemini;
  try {
    return await fn(userPrompt, apiKey, signal, true);
  } catch (err) {
    if (err instanceof UpstreamError && err.status === 400) {
      console.warn(
        `[interpret] ${err.provider} 400, retrying without schema: ${err.detail.slice(0, 300)}`
      );
      return await fn(userPrompt, apiKey, signal, false);
    }
    throw err;
  }
}

function validateReferences(
  output: InterpretOutput,
  activeGuideId: string | null
): boolean {
  if (output.guide_id !== null && !getGuideById(output.guide_id)) {
    return false;
  }

  if (output.matched_step_id !== null) {
    const targetGuide = getGuideById(output.guide_id ?? activeGuideId);
    if (!targetGuide || !getStep(targetGuide, output.matched_step_id)) {
      return false;
    }
  }

  return true;
}

export async function POST(request: Request) {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const provider = process.env.LLM_PROVIDER?.trim().toLowerCase();

  if (!apiKey) {
    return NextResponse.json({ error: "key not set" }, { status: 501 });
  }

  if (provider !== "anthropic" && provider !== "gemini") {
    return NextResponse.json({ error: "key not set" }, { status: 501 });
  }

  // Two-tier rate limit for shared Wi-Fi networks before parsing/calling the model.
  const limit = checkSharedNetworkRateLimit(request, "interpret", 15, 60_000, 450);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Please wait a minute and try again." },
      { status: 429 }
    );
  }

  let body: InterpretRequestPayload;
  try {
    body = (await request.json()) as InterpretRequestPayload;
    if (typeof body.text !== "string" || !body.text.trim()) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 });
    }
    if (body.text.length > MAX_INTERPRET_TEXT_CHARS) {
      return NextResponse.json(
        { error: "Text must be 500 characters or less" },
        { status: 413 }
      );
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // Per-instance concurrency cap shared with /api/screen/ask (max 5 in-flight).
  const releaseSlot = acquireInFlightSlot("llm-expensive");
  if (!releaseSlot) {
    return NextResponse.json(
      { error: "Busy, please try again." },
      { status: 429 }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), INTERPRET_TIMEOUT_MS);

  try {
    const userPrompt = buildUserPrompt(body);
    const rawResult = await callProvider(
      provider,
      userPrompt,
      apiKey,
      controller.signal
    );

    const parsed = InterpretOutputSchema.safeParse(rawResult);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid interpreter output" },
        { status: 502 }
      );
    }

    if (!validateReferences(parsed.data, body.activeGuideId ?? null)) {
      return NextResponse.json(
        { error: "Unknown guide or step reference" },
        { status: 502 }
      );
    }

    return NextResponse.json(parsed.data, { status: 200 });
  } catch (err) {
    if (err instanceof UpstreamError) {
      console.error(
        `[interpret] ${err.provider} error ${err.status}: ${err.detail.slice(0, 300)}`
      );
    } else {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[interpret] failed: ${message}`);
    }
    return NextResponse.json(
      { error: "Interpretation service unavailable" },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeout);
    releaseSlot();
  }
}
