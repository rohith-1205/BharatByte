/**
 * Shared server-side JSON caller for the configured optional LLM provider
 * (Anthropic claude-haiku-5-5 or Gemini gemini-2.5-flash-lite).
 * Enforces request timeouts with AbortController and logs only provider + HTTP status on errors.
 */

const ANTHROPIC_MODEL = "claude-haiku-5-5";
const GEMINI_MODEL = "gemini-2.5-flash-lite";

export type SupportedLlmProvider = "anthropic" | "gemini";

export interface LlmJsonCallOptions {
  system: string;
  user: string;
  maxTokens: number;
  timeoutMs: number;
}

export class LlmProviderError extends Error {
  constructor(
    readonly provider: SupportedLlmProvider,
    readonly status: number | null,
    message: string
  ) {
    super(message);
  }
}

function getConfiguredProvider(): {
  provider: SupportedLlmProvider;
  apiKey: string;
} | null {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const rawProvider = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (!apiKey) return null;
  if (rawProvider !== "anthropic" && rawProvider !== "gemini") return null;
  return { provider: rawProvider, apiKey };
}

/**
 * Returns true when both LLM_PROVIDER ("anthropic" | "gemini") and LLM_API_KEY are set.
 */
export function isLlmConfigured(): boolean {
  return getConfiguredProvider() !== null;
}

function parseModelJson(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const first = trimmed.indexOf("{");
    const last = trimmed.lastIndexOf("}");
    if (first !== -1 && last > first) {
      return JSON.parse(trimmed.slice(first, last + 1));
    }
    throw new Error("Invalid JSON from LLM provider");
  }
}

async function callAnthropicJson(
  opts: LlmJsonCallOptions,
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
      max_tokens: opts.maxTokens,
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
    }),
    signal,
  });

  if (!response.ok) {
    throw new LlmProviderError(
      "anthropic",
      response.status,
      `anthropic HTTP ${response.status}`
    );
  }

  const data = (await response.json()) as {
    content?: Array<{ text?: string }>;
  };
  const rawText = data.content?.find((b) => typeof b.text === "string")?.text;
  if (!rawText) {
    throw new LlmProviderError("anthropic", 200, "Empty anthropic response");
  }
  return parseModelJson(rawText);
}

async function callGeminiJson(
  opts: LlmJsonCallOptions,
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
        parts: [{ text: opts.system }],
      },
      contents: [
        {
          role: "USER",
          parts: [{ text: opts.user }],
        },
      ],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: opts.maxTokens,
        responseMimeType: "application/json",
      },
    }),
    signal,
  });

  if (!response.ok) {
    throw new LlmProviderError(
      "gemini",
      response.status,
      `gemini HTTP ${response.status}`
    );
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new LlmProviderError("gemini", 200, "Empty gemini response");
  }
  return parseModelJson(rawText);
}

/**
 * Sends a system + user prompt to the configured LLM provider and returns parsed JSON.
 * Throws if unconfigured, timed out, upstream non-200, or unparseable JSON.
 */
export async function callLlmJson(opts: LlmJsonCallOptions): Promise<unknown> {
  const config = getConfiguredProvider();
  if (!config) {
    throw new Error("ai_unavailable");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs);

  try {
    return config.provider === "anthropic"
      ? await callAnthropicJson(opts, config.apiKey, controller.signal)
      : await callGeminiJson(opts, config.apiKey, controller.signal);
  } catch (err) {
    if (err instanceof LlmProviderError) {
      console.error(`[llm] ${err.provider} error ${err.status ?? "unknown"}`);
      throw err;
    }
    const status = err instanceof Error && err.name === "AbortError" ? "timeout" : "error";
    console.error(`[llm] ${config.provider} ${status}`);
    throw new LlmProviderError(
      config.provider,
      null,
      `${config.provider} ${status}`
    );
  } finally {
    clearTimeout(timeout);
  }
}
