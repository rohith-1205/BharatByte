/**
 * Integration tests for POST /api/screen/ask.
 * Covers keyless 501 fallback, strict input validation (rejecting image fields and >40 words),
 * same-origin CSRF enforcement, deterministic safety short-circuit before LLM calls,
 * digit redaction + target_word grounding, unsafe-reply neutralization, timeout handling,
 * and IP rate limiting (8 requests/minute).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/screen/ask/route";
import { clearRateLimits } from "@/lib/security/rateLimit";

function makeRequest(
  body: unknown,
  options: {
    origin?: string | null;
    ip?: string;
    contentType?: string;
  } = {}
): Request {
  const headers = new Headers();
  if (options.contentType !== undefined) {
    headers.set("content-type", options.contentType);
  } else {
    headers.set("content-type", "application/json");
  }
  if (options.origin !== null) {
    headers.set("origin", options.origin ?? "http://localhost:3000");
  }
  if (options.ip) {
    headers.set("x-forwarded-for", options.ip);
  }

  return new Request("http://localhost:3000/api/screen/ask", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

describe("POST /api/screen/ask", () => {
  beforeEach(() => {
    clearRateLimits();
    vi.stubEnv("LLM_PROVIDER", "");
    vi.stubEnv("LLM_API_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    clearRateLimits();
  });

  it("returns 501 ai_unavailable with no-store when no LLM key is configured", async () => {
    const res = await POST(
      makeRequest({
        question: "Which button confirms the order?",
        screenWords: ["Back", "Confirm"],
        lang: "en",
      })
    );

    expect(res.status).toBe(501);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "ai_unavailable" });
  });

  it("rejects image fields and oversized screenWords arrays with 400", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");

    const withImage = await POST(
      makeRequest({
        question: "Where do I tap?",
        screenWords: ["Next"],
        lang: "en",
        image: "data:image/png;base64,AAA",
      })
    );
    expect(withImage.status).toBe(400);

    const tooManyWords = await POST(
      makeRequest({
        question: "Where do I tap?",
        screenWords: Array.from({ length: 41 }, (_, i) => `Word${i}`),
        lang: "en",
      })
    );
    expect(tooManyWords.status).toBe(400);
  });

  it("rejects cross-origin requests with 403", async () => {
    const res = await POST(
      makeRequest(
        {
          question: "What button next?",
          screenWords: ["Confirm"],
          lang: "en",
        },
        { origin: "https://evil.example" }
      )
    );

    expect(res.status).toBe(403);
    const data = (await res.json()) as { error?: { code?: string } };
    expect(data.error?.code).toBe("forbidden");
  });

  it("short-circuits on safety risks before checking keys or calling LLM", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        question: "Should I share my OTP with customer care?",
        screenWords: ["Support", "Share"],
        lang: "en",
      })
    );

    expect(res.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await res.json()).toEqual({
      kind: "safety",
      reason: "otp_pin",
    });
  });

  it("redacts 4-8 digit numbers before calling LLM and grounds target_word against screenWords", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");

    let sentUserPayload = "";
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const parsedBody = JSON.parse(String(init?.body ?? "{}")) as {
        messages?: Array<{ content?: string }>;
      };
      sentUserPayload = parsedBody.messages?.[0]?.content ?? "";

      return new Response(
        JSON.stringify({
          content: [
            {
              text: JSON.stringify({
                reply_text: "Tap 'Send' at the bottom right.",
                target_word: "send",
                cannot_help: false,
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        question: "Call 987654 to send message?",
        screenWords: ["Back", "432109", "Send"],
        lang: "en",
        appHint: "WhatsApp",
      })
    );

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sentUserPayload).not.toContain("987654");
    expect(sentUserPayload).not.toContain("432109");
    expect(sentUserPayload).toContain("[REDACTED]");

    expect(await res.json()).toEqual({
      kind: "answer",
      reply_text: "Tap 'Send' at the bottom right.",
      target_word: "Send",
      cannot_help: false,
    });

    // If the model invents a word not present on the screen, target_word must become null.
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          content: [
            {
              text: JSON.stringify({
                reply_text: "Tap 'Checkout'.",
                target_word: "Checkout",
                cannot_help: false,
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const resUnmatched = await POST(
      makeRequest({
        question: "How do I continue?",
        screenWords: ["Back", "Next"],
        lang: "en",
      })
    );
    expect(resUnmatched.status).toBe(200);
    expect(await resUnmatched.json()).toEqual({
      kind: "answer",
      reply_text: "Tap 'Checkout'.",
      target_word: null,
      cannot_help: false,
    });
  });

  it("replaces unsafe LLM replies and returns 502 on upstream failure/timeout", async () => {
    vi.stubEnv("LLM_PROVIDER", "gemini");
    vi.stubEnv("LLM_API_KEY", "test-key");

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply_text: "Please enter your OTP and share it now.",
                      target_word: "Next",
                      cannot_help: false,
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const unsafeRes = await POST(
      makeRequest({
        question: "What does this screen do?",
        screenWords: ["Verify", "Next"],
        lang: "en",
      })
    );
    expect(unsafeRes.status).toBe(200);
    expect(await unsafeRes.json()).toEqual({
      kind: "answer",
      reply_text: "I can't help with this one. Please ask your family.",
      target_word: null,
      cannot_help: true,
    });

    fetchMock.mockRejectedValueOnce(new DOMException("Aborted", "AbortError"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const timeoutRes = await POST(
      makeRequest({
        question: "Where do I tap?",
        screenWords: ["Next"],
        lang: "en",
      })
    );
    expect(timeoutRes.status).toBe(502);
    expect(await timeoutRes.json()).toEqual({
      error: "ai_unavailable",
      message: "AI help is not available right now.",
    });
    expect(errorSpy).toHaveBeenCalled();
  });

  it("enforces IP rate limiting at 8 requests per minute", async () => {
    for (let i = 0; i < 8; i += 1) {
      const res = await POST(
        makeRequest(
          {
            question: "What button next?",
            screenWords: ["Next"],
            lang: "en",
          },
          { ip: "203.0.113.9" }
        )
      );
      expect(res.status).toBe(501);
    }

    const limited = await POST(
      makeRequest(
        {
          question: "One more time",
          screenWords: ["Next"],
          lang: "en",
        },
        { ip: "203.0.113.9" }
      )
    );
    expect(limited.status).toBe(429);
    const body = (await limited.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("rate_limited");
  });
});
