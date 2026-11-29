/**
 * POST /api/tts
 * Server route for Sarvam AI Bulbul text-to-speech (model: bulbul:v3).
 * Uses clear, warm speakers per language, slightly slow pace (0.85),
 * in-memory caching keyed by SHA-256 hash of text + lang, and an 8-second timeout.
 * Returns 501 { error: "key not set" } when SARVAM_API_KEY is missing, and 502 on failures.
 */
import { NextResponse } from "next/server";
import { redact } from "@/lib/redact";
import { getCachedTtsAudio, setCachedTtsAudio } from "@/lib/ttsCache";
import type { Lang } from "@/lib/types";

const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";
const TTS_TIMEOUT_MS = 8000;
const MAX_TTS_TEXT_CHARS = 500;

const LANG_CODE_MAP: Record<Lang, string> = {
  en: "en-IN",
  ta: "ta-IN",
  hi: "hi-IN",
};

// Valid warm speakers from Sarvam Bulbul v3 documentation.
const SPEAKER_MAP: Record<Lang, string> = {
  ta: "kavitha",
  hi: "priya",
  en: "simran",
};

/**
 * Calls Sarvam's Bulbul v3 REST API with an 8-second timeout and returns base64 WAV audio.
 */
async function callSarvamTts(
  text: string,
  lang: Lang,
  apiKey: string
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);

  try {
    const response = await fetch(SARVAM_TTS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey,
      },
      body: JSON.stringify({
        text,
        language_code: LANG_CODE_MAP[lang],
        model: "bulbul:v3",
        speaker: SPEAKER_MAP[lang],
        pace: 0.85,
        speech_sample_rate: 22050,
        output_audio_codec: "wav",
      }),
      signal: controller.signal,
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
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ error: "key not set" }, { status: 501 });
  }

  try {
    const body = (await request.json()) as { text?: string; lang?: Lang };
    const rawText = typeof body.text === "string" ? body.text : "";
    if (rawText.length > MAX_TTS_TEXT_CHARS) {
      return NextResponse.json(
        { error: "Text must be 500 characters or less" },
        { status: 413 }
      );
    }
    const safeText = redact(rawText).trim();
    if (!safeText) {
      return NextResponse.json({ error: "Text is required" }, { status: 400 });
    }

    const lang: Lang =
      body.lang === "ta" || body.lang === "hi" ? body.lang : "en";

    const cached = getCachedTtsAudio(safeText, lang);
    if (cached) {
      return NextResponse.json(
        { audioBase64: cached, mimeType: "audio/wav", cached: true },
        { status: 200 }
      );
    }

    const audioBase64 = await callSarvamTts(safeText, lang, apiKey);
    setCachedTtsAudio(safeText, lang, audioBase64);

    return NextResponse.json(
      { audioBase64, mimeType: "audio/wav", cached: false },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Text-to-speech service unavailable" },
      { status: 502 }
    );
  }
}
