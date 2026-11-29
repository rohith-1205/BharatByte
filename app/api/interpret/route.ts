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

const SYSTEM_PROMPT =
  "You classify what an elderly user said into JSON only. Never write instructions or advice. Allowed intents: start_task, command, describe_screen, other.";

const INTERPRET_TIMEOUT_MS = 5000;
const ANTHROPIC_MODEL = "claude-haiku-5-5";
const GEMINI_MODEL = "gemini-2.5-flash-lite";

function buildUserPrompt(payload: InterpretRequestPayload): string {
  return JSON.stringify({
    utterance: redact(payload.text),
    lang: payload.lang,
    activeGuideId: payload.activeGuideId,
    currentStepId: payload.currentStepId,
    guides: payload.guides,
  });
}

async function callAnthropic(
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
      max_tokens: 256,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userPrompt }],
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              intent: {
                type: "string",
                enum: ["start_task", "command", "describe_screen", "other"],
              },
              guide_id: { type: ["string", "null"] },
              command: {
                type: ["string", "null"],
                enum: [
                  "done",
                  "repeat",
                  "simplify",
                  "back",
                  "stuck",
                  "help",
                  null,
                ],
              },
              matched_step_id: { type: ["string", "null"] },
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
      },
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`Anthropic failed with status ${response.status}`);
  }

  const data = (await response.json()) as {
    content?: Array<{ text?: string }>;
  };
  const rawJson = data.content?.[0]?.text;
  if (!rawJson) {
    throw new Error("Empty Anthropic response");
  }
  return JSON.parse(rawJson);
}

async function callGemini(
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
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: "USER",
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            intent: {
              type: "STRING",
              enum: ["start_task", "command", "describe_screen", "other"],
            },
            guide_id: { type: "STRING", nullable: true },
            command: {
              type: "STRING",
              nullable: true,
              enum: ["done", "repeat", "simplify", "back", "stuck", "help"],
            },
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
        },
      },
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`Gemini failed with status ${response.status}`);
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
  return JSON.parse(rawJson);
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

  let body: InterpretRequestPayload;
  try {
    body = (await request.json()) as InterpretRequestPayload;
    if (typeof body.text !== "string" || !body.text.trim()) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), INTERPRET_TIMEOUT_MS);

  try {
    const userPrompt = buildUserPrompt(body);
    const rawResult =
      provider === "anthropic"
        ? await callAnthropic(userPrompt, apiKey, controller.signal)
        : await callGemini(userPrompt, apiKey, controller.signal);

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
  } catch {
    return NextResponse.json(
      { error: "Interpretation service unavailable" },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeout);
  }
}
