/**
 * Server-only helper that checks optional environment variables without
 * exposing secret values or throwing when keys are missing.
 */

export interface ProviderStatus {
  openai: "configured" | "key not set";
  gemini: "configured" | "key not set";
  mode: "enhanced" | "offline-rule-based";
}

/**
 * Reads optional API keys strictly from server environment variables.
 */
export function getOptionalProviderStatus(): ProviderStatus {
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());

  return {
    openai: hasOpenAI ? "configured" : "key not set",
    gemini: hasGemini ? "configured" : "key not set",
    mode: hasOpenAI || hasGemini ? "enhanced" : "offline-rule-based",
  };
}
