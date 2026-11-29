/**
 * Tests for /api/status and /api/assist route handlers with no API keys set.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as getStatus } from "@/app/api/status/route";
import { POST as postAssist } from "@/app/api/assist/route";

describe("API routes without keys", () => {
  const originalOpenAI = process.env.OPENAI_API_KEY;
  const originalGemini = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    if (originalOpenAI !== undefined) process.env.OPENAI_API_KEY = originalOpenAI;
    if (originalGemini !== undefined) process.env.GEMINI_API_KEY = originalGemini;
  });

  it("GET /api/status reports 'key not set' gracefully without crashing", async () => {
    const response = await getStatus();
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toEqual({
      openai: "key not set",
      gemini: "key not set",
      mode: "offline-rule-based",
    });
  });

  it("POST /api/assist redacts 4-8 digit numbers and runs safety + rule matcher", async () => {
    const req = new Request("http://localhost/api/assist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "Caller asked for OTP 549210",
        language: "en",
        screenId: "home",
      }),
    });

    const response = await postAssist(req);
    expect(response.status).toBe(200);
    const data = await response.json();

    expect(data.hadRedaction).toBe(true);
    expect(data.sanitizedText).toBe("Caller asked for OTP [REDACTED-NUMBER]");
    expect(data.safety.isSafe).toBe(false);
    expect(data.safety.ruleId).toBe("OTP_PIN_SCAM");
    expect(data.providerStatus.openai).toBe("key not set");
  });
});
