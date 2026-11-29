/**
 * POST /api/assist
 * Optional server-side intent classification upgrade.
 * Safety rules and guide steps always come from deterministic code and fixed JSON.
 * 4-8 digit numbers are redacted before any processing or optional API call.
 */
import { NextResponse } from "next/server";
import { matchVoiceInput } from "@/lib/matcher";
import { redactSensitiveNumbers } from "@/lib/redact";
import { evaluateSafetyRules } from "@/lib/safety";
import { getOptionalProviderStatus } from "@/lib/serverConfig";
import type { LanguageCode, SimulatedScreenId, VoiceIntent } from "@/lib/types";

const ALLOWED_INTENTS: VoiceIntent[] = [
  "start_flow",
  "next_step",
  "prev_step",
  "repeat_step",
  "screen_different",
  "recover_popup",
  "recover_cart",
  "recover_gps",
  "scam_help",
  "draft_whatsapp",
  "unknown",
];

async function classifyWithOptionalOpenAI(
  sanitizedText: string,
  apiKey: string
): Promise<VoiceIntent | null> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0,
      max_tokens: 20,
      messages: [
        {
          role: "system",
          content: `Classify the user utterance into ONLY one intent from: ${ALLOWED_INTENTS.join(", ")}. Reply with the single intent word only.`,
        },
        { role: "user", content: sanitizedText },
      ],
    }),
  });

  if (!response.ok) return null;
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const candidate = data.choices?.[0]?.message?.content?.trim() as VoiceIntent;
  return ALLOWED_INTENTS.includes(candidate) ? candidate : null;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      text?: string;
      language?: LanguageCode;
      screenId?: SimulatedScreenId;
    };

    const rawText = typeof body.text === "string" ? body.text : "";
    const { sanitized, hadRedaction } = redactSensitiveNumbers(rawText);

    // Safety rules and rule-based intent matching always run in code first.
    const safety = evaluateSafetyRules(sanitized, body.screenId);
    let match = matchVoiceInput(sanitized);

    const status = getOptionalProviderStatus();
    let usedOptionalAI = false;

    if (
      match.intent === "unknown" &&
      sanitized.length > 0 &&
      status.openai === "configured" &&
      process.env.OPENAI_API_KEY
    ) {
      try {
        const aiIntent = await classifyWithOptionalOpenAI(
          sanitized,
          process.env.OPENAI_API_KEY
        );
        if (aiIntent && aiIntent !== "unknown") {
          match = {
            intent: aiIntent,
            confidence: "medium",
            matchedKeywords: ["optional_ai_classifier"],
          };
          usedOptionalAI = true;
        }
      } catch {
        // Fall back silently to deterministic rule-based matching.
      }
    }

    return NextResponse.json({
      sanitizedText: sanitized,
      hadRedaction,
      safety,
      match,
      usedOptionalAI,
      providerStatus: status,
    });
  } catch {
    return NextResponse.json(
      {
        error: "Invalid request payload",
        providerStatus: getOptionalProviderStatus(),
      },
      { status: 400 }
    );
  }
}
