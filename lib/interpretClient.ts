/**
 * Client-side helper for calling /api/interpret only when /api/status reports llm is true.
 * Sends strictly redacted text and returns null on missing key, network error, or invalid response.
 */
import type { InterpretRequestPayload } from "@/lib/interpretSchema";
import { redact } from "@/lib/redact";

/**
 * Calls POST /api/interpret if the server has an optional LLM key configured.
 */
export async function requestLlmInterpretation(
  payload: InterpretRequestPayload
): Promise<unknown | null> {
  try {
    const statusRes = await fetch("/api/status");
    if (!statusRes.ok) return null;
    const status = (await statusRes.json()) as { llm?: boolean };
    if (!status.llm) return null;

    const response = await fetch("/api/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        text: redact(payload.text),
      }),
    });

    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}
