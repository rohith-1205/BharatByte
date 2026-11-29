/**
 * POST /api/stt
 * Optional server route for Sarvam AI Saaras speech-to-text.
 * Returns 501 { error: "key not set" } when SARVAM_API_KEY is missing.
 * Always redacts 4-8 digit numbers before returning and never logs raw transcripts.
 */
import { NextResponse } from "next/server";
import { redact } from "@/lib/redact";

const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";

/**
 * Calls Sarvam's Saaras REST API with multipart/form-data audio and returns raw transcript.
 */
async function callSarvamStt(
  audioFile: Blob,
  languageCode: string | null,
  apiKey: string
): Promise<{ transcript: string; language_code: string | null }> {
  const outgoing = new FormData();
  outgoing.append("file", audioFile, "speech.webm");
  outgoing.append("model", "saaras:v4");
  outgoing.append("mode", "transcribe");
  if (languageCode) {
    outgoing.append("language_code", languageCode);
  }

  const response = await fetch(SARVAM_STT_URL, {
    method: "POST",
    headers: {
      "api-subscription-key": apiKey,
    },
    body: outgoing,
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
    language_code:
      typeof data.language_code === "string" ? data.language_code : languageCode,
  };
}

export async function POST(request: Request) {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ error: "key not set" }, { status: 501 });
  }

  try {
    const incoming = await request.formData();
    const file = incoming.get("file");
    const langField = incoming.get("language_code");
    const languageCode = typeof langField === "string" ? langField : null;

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
    const result = await callSarvamStt(blob, languageCode, apiKey);
    const safeTranscript = redact(result.transcript);

    return NextResponse.json(
      {
        transcript: safeTranscript,
        language_code: result.language_code,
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
