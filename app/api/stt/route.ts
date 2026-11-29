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
const MAX_STT_AUDIO_BYTES = 1 * 1024 * 1024;

function mapSarvamLanguageCode(code: string | undefined): Lang | null {
  if (!code) return null;
  const lower = code.toLowerCase();
  if (lower.startsWith("ta")) return "ta";
  if (lower.startsWith("hi")) return "hi";
  if (lower.startsWith("en")) return "en";
  return null;
}

function pickAudioFilename(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("wav")) return "speech.wav";
  if (lower.includes("ogg")) return "speech.ogg";
  if (lower.includes("mp4")) return "speech.mp4";
  return "speech.webm";
}

function extractSafeErrorMessage(rawBody: string, fallback: string): string {
  if (!rawBody) return fallback;
  try {
    const parsed = JSON.parse(rawBody) as {
      message?: unknown;
      detail?: unknown;
      error?: unknown;
    };
    if (
      typeof parsed.error === "object" &&
      parsed.error !== null &&
      "message" in parsed.error &&
      typeof (parsed.error as { message?: unknown }).message === "string"
    ) {
      return (parsed.error as { message: string }).message;
    }
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return parsed.error.trim();
    }
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return parsed.message.trim();
    }
    if (typeof parsed.detail === "string" && parsed.detail.trim()) {
      return parsed.detail.trim();
    }
  } catch {
    return rawBody.slice(0, 200);
  }
  return fallback;
}

class SarvamSttError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/**
 * Calls Sarvam's Saaras REST API with automatic language detection and codemix mode.
 * saaras:v4 accepts WebM/Opus, WAV, OGG, MP4, etc. with mode="codemix" and language_code="unknown".
 */
async function callSarvamStt(
  audioFile: Blob,
  apiKey: string
): Promise<{ transcript: string; detectedLang: Lang | null }> {
  const outgoing = new FormData();
  outgoing.append("file", audioFile, pickAudioFilename(audioFile.type));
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
      const rawError = await response.text().catch(() => "");
      const sarvamMessage = extractSafeErrorMessage(
        rawError,
        response.statusText || "Upstream error"
      );
      console.error(`Sarvam STT failed (${response.status}): ${sarvamMessage}`);
      throw new SarvamSttError(response.status, sarvamMessage);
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

    const audioBuffer = await file.arrayBuffer();
    if (audioBuffer.byteLength > MAX_STT_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Audio file must be 1 MB or smaller" },
        { status: 413 }
      );
    }

    const baseMime = (file.type || "audio/webm").split(";")[0].trim() || "audio/webm";
    const blob = new Blob([audioBuffer], {
      type: baseMime,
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
  } catch (err) {
    const upstreamStatus =
      err instanceof SarvamSttError ? err.status : undefined;
    return NextResponse.json(
      {
        error: "Speech recognition service unavailable",
        ...(upstreamStatus ? { upstreamStatus } : {}),
      },
      { status: 502 }
    );
  }
}
