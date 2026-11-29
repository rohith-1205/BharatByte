/**
 * POST /api/tts
 * Optional server route for Sarvam AI Bulbul text-to-speech.
 * Returns 501 { error: "key not set" } when SARVAM_API_KEY is missing.
 * Redacts 4-8 digit numbers before sending text upstream and never logs transcripts.
 */
import { NextResponse } from "next/server";
import { redact } from "@/lib/redact";
import type { Lang } from "@/lib/types";

const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";

const LANG_CODE_MAP: Record<Lang, string> = {
  en: "en-IN",
  ta: "ta-IN",
  hi: "hi-IN",
};

/**
 * Calls Sarvam's Bulbul REST API and returns the base64-encoded WAV audio string.
 */
async function callSarvamTts(
  text: string,
  languageCode: string,
  apiKey: string
): Promise<string> {
  const response = await fetch(SARVAM_TTS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-subscription-key": apiKey,
    },
    body: JSON.stringify({
      text,
      language_code: languageCode,
      model: "bulbul:v3",
      pace: 0.85,
      speech_sample_rate: 22050,
      output_audio_codec: "wav",
    }),
  });

  if (!response.ok) {
    throw new Error(`Sarvam TTS failed with status ${response.status}`);
  }

  const data = (await response.json()) as { audios?: string[] };
  const audioBase64 = data.audios?.[0];
  if (!audioBase64) {
    throw new Error("Sarvam TTS returned no audio");
  }

  return audioBase64;
}

export async function POST(request: Request) {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ error: "key not set" }, { status: 501 });
  }

  try {
    const body = (await request.json()) as { text?: string; lang?: Lang };
    const safeText = redact(typeof body.text === "string" ? body.text : "").trim();
    if (!safeText) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 });
    }

    const lang: Lang =
      body.lang === "ta" || body.lang === "hi" ? body.lang : "en";
    const audioBase64 = await callSarvamTts(
      safeText,
      LANG_CODE_MAP[lang],
      apiKey
    );

    return NextResponse.json(
      { audioBase64, mimeType: "audio/wav" },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Text-to-speech service unavailable" },
      { status: 502 }
    );
  }
}
