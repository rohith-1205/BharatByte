/**
 * POST /api/stt
 * Server route for Sarvam AI Saaras speech-to-text (model: saaras:v4, mode: codemix).
 * Uses automatic language detection (language_code: "unknown"), 8-second timeout,
 * and redacts 4-8 digit numbers before returning { text, confidence, detectedLang }.
 * Returns 501 { error: "key not set" } when SARVAM_API_KEY is missing, and 502 on failures.
 * Never logs audio or raw transcripts.
 */
import { NextResponse } from "next/server";
import { redact } from "@/lib/redact";
import type { Lang } from "@/lib/types";

const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";
const STT_TIMEOUT_MS = 8000;

function mapSarvamLanguageCode(code: string | undefined): Lang | null {
  if (!code) return null;
  const lower = code.toLowerCase();
  if (lower.startsWith("ta")) return "ta";
  if (lower.startsWith("hi")) return "hi";
  if (lower.startsWith("en")) return "en";
  return null;
}

/**
 * Calls Sarvam's Saaras REST API with automatic language detection and codemix mode.
 */
async function callSarvamStt(
  audioFile: Blob,
  apiKey: string
): Promise<{ transcript: string; detectedLang: Lang | null }> {
  const outgoing = new FormData();
  outgoing.append("file", audioFile, "speech.webm");
  outgoing.append("model", "saaras:v4");
  outgoing.append("mode", "codemix");
  outgoing.append("language_code", "unknown");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STT_TIMEOUT_MS);

  try {
    const response = await fetch(SARVAM_STT_URL, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
      },
      body: outgoing,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Sarvam STT failed with status ${response.status}`);
    }

    const data = (await response.json()) as {
      transcript?: string;
      language_code?: string;
    };

    return {
      transcript: typeof data.transcript === "string" ? data.transcript : "",
      detectedLang: mapSarvamLanguageCode(data.language_code),
    };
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
    const incoming = await request.formData();
    const file = incoming.get("file");

    if (
      !file ||
      typeof file === "string" ||
      typeof (file as Blob).arrayBuffer !== "function"
    ) {
      return NextResponse.json(
        { error: "Audio file is required" },
        { status: 400 }
      );
    }

    const blob = new Blob([await file.arrayBuffer()], {
      type: file.type || "audio/webm",
    });

    const result = await callSarvamStt(blob, apiKey);
    const safeText = redact(result.transcript).trim();

    return NextResponse.json(
      {
        text: safeText,
        confidence: safeText.length > 0 ? 0.9 : 0,
        detectedLang: result.detectedLang,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Speech recognition service unavailable" },
      { status: 502 }
    );
  }
}
