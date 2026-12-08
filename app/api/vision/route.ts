/**
 * POST /api/vision
 * Optional screenshot-reading route for the "What do you see?" recovery step.
 * Accepts one png/jpg/webp image (<= 2 MB), never saves it, extracts only visible
 * button/title words via structured JSON output validated with Zod, and redacts
 * any 4-8 digit numbers before returning { visible_words }.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { redact } from "@/lib/redact";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const VISION_TIMEOUT_MS = 8000;

const ALLOWED_MIME_TYPES: Record<string, "image/png" | "image/jpeg" | "image/webp"> =
  {
    "image/png": "image/png",
    "image/jpeg": "image/jpeg",
    "image/jpg": "image/jpeg",
    "image/webp": "image/webp",
  };

const VisionOutputSchema = z.object({
  visible_words: z.array(z.string()).max(60),
});

const SYSTEM_PROMPT =
  "List ONLY the visible button labels and title words on this phone screen as JSON { visible_words: string[] }. Never write instructions, advice, or personal numbers.";

async function callGeminiVision(
  base64Data: string,
  mimeType: string,
  apiKey: string,
  signal: AbortSignal
): Promise<unknown> {
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent";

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
          parts: [
            { text: "Extract visible button and title words as JSON." },
            { inlineData: { mimeType, data: base64Data } },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            visible_words: {
              type: "ARRAY",
              items: { type: "STRING" },
            },
          },
          required: ["visible_words"],
        },
      },
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`Gemini vision failed with status ${response.status}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) {
    throw new Error("Empty Gemini vision response");
  }
  return JSON.parse(rawJson);
}

async function callAnthropicVision(
  base64Data: string,
  mimeType: "image/png" | "image/jpeg" | "image/webp",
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
      model: "claude-haiku-5-5",
      max_tokens: 256,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mimeType,
                data: base64Data,
              },
            },
            {
              type: "text",
              text: "Extract visible button and title words as JSON.",
            },
          ],
        },
      ],
      output_config: {
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            properties: {
              visible_words: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: ["visible_words"],
            additionalProperties: false,
          },
        },
      },
    }),
    signal,
  });

  if (!response.ok) {
    throw new Error(`Anthropic vision failed with status ${response.status}`);
  }

  const data = (await response.json()) as {
    content?: Array<{ text?: string }>;
  };
  const rawJson = data.content?.[0]?.text;
  if (!rawJson) {
    throw new Error("Empty Anthropic vision response");
  }
  return JSON.parse(rawJson);
}

export async function POST(request: Request) {
  // Cloud vision is disabled by default so screenshots stay strictly on-device.
  if (process.env.ALLOW_CLOUD_VISION !== "true") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const apiKey = process.env.LLM_API_KEY?.trim();
  const provider = process.env.LLM_PROVIDER?.trim().toLowerCase();

  if (!apiKey || (provider !== "anthropic" && provider !== "gemini")) {
    return NextResponse.json({ error: "key not set" }, { status: 501 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = formData.get("image") ?? formData.get("file");
  if (
    !file ||
    typeof file === "string" ||
    typeof (file as Blob).arrayBuffer !== "function"
  ) {
    return NextResponse.json(
      { error: "Image file is required" },
      { status: 400 }
    );
  }

  let mimeType = ALLOWED_MIME_TYPES[file.type.toLowerCase()];
  if (!mimeType && "name" in file && typeof file.name === "string") {
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith(".png")) mimeType = "image/png";
    else if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg"))
      mimeType = "image/jpeg";
    else if (lowerName.endsWith(".webp")) mimeType = "image/webp";
  }
  if (!mimeType) {
    return NextResponse.json(
      { error: "Only PNG, JPG, or WebP images are supported" },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.byteLength === 0) {
    return NextResponse.json({ error: "Image file is empty" }, { status: 400 });
  }
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Image must be 2 MB or smaller" },
      { status: 413 }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VISION_TIMEOUT_MS);

  try {
    const base64Data = buffer.toString("base64");
    const rawResult =
      provider === "anthropic"
        ? await callAnthropicVision(
            base64Data,
            mimeType,
            apiKey,
            controller.signal
          )
        : await callGeminiVision(
            base64Data,
            mimeType,
            apiKey,
            controller.signal
          );

    const parsed = VisionOutputSchema.safeParse(rawResult);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid vision output" },
        { status: 502 }
      );
    }

    const safeWords = parsed.data.visible_words
      .map((word) => redact(word).trim())
      .filter((word) => word.length > 0);

    return NextResponse.json({ visible_words: safeWords }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Screenshot reading service unavailable" },
      { status: 502 }
    );
  } finally {
    clearTimeout(timeout);
  }
}
