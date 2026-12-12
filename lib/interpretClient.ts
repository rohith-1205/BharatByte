/**
 * Client-side helper for calling /api/interpret only when /api/status reports llm is true.
 * Uses fetchJson (8s timeout) and sends strictly redacted text; returns null on missing key,
 * network error, busy response, or invalid payload.
 */
import type { InterpretRequestPayload } from "@/lib/interpretSchema";
import { fetchJson } from "@/lib/net";
import { redact } from "@/lib/redact";

/**
 * Calls POST /api/interpret if the server has an optional LLM key configured.
 */
export async function requestLlmInterpretation(
  payload: InterpretRequestPayload
): Promise<unknown | null> {
  try {
    const { response: statusRes, body: statusBody } = await fetchJson(
      "/api/status",
      { cache: "no-store" }
    );
    if (!statusRes.ok) return null;
    const status = statusBody as { llm?: boolean } | null;
    if (!status?.llm) return null;

    const { response, body } = await fetchJson("/api/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        text: redact(payload.text),
      }),
    });

    if (!response.ok) return null;
    return body;
  } catch {
    return null;
  }
}
