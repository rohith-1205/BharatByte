/**
 * Integration tests for POST /api/screen/ask.
 * Covers keyless 501 fallback, strict screenLines Zod schema (rejecting image/screenWords),
 * same-origin CSRF enforcement, deterministic safety short-circuit before LLM calls,
 * digit redaction + substring target_text grounding, Tamil/Hindi 800-token handling &
 * 320-char sentence shortening, truncation ("truncated") & schema ("schema_invalid") logging,
 * unsafe-reply neutralization, timeout handling, and IP rate limiting (8 req/min).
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
        screenLines: [
          { text: "Confirm", zone: "bottom" },
          { text: "Back", zone: "top" },
        ],
        lang: "en",
      })
    );

    expect(res.status).toBe(501);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "ai_unavailable" });
  });

  it("rejects legacy screenWords, image fields, and >60 screenLines with 400", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");

    const withImage = await POST(
      makeRequest({
        question: "Where do I tap?",
        screenLines: [{ text: "Next", zone: "bottom" }],
        lang: "en",
        image: "data:image/png;base64,AAA",
      })
    );
    expect(withImage.status).toBe(400);

    const withLegacyWords = await POST(
      makeRequest({
        question: "Where do I tap?",
        screenWords: ["Next"],
        lang: "en",
      })
    );
    expect(withLegacyWords.status).toBe(400);

    const tooManyLines = await POST(
      makeRequest({
        question: "Where do I tap?",
        screenLines: Array.from({ length: 61 }, (_, i) => ({
          text: `Line ${i}`,
          zone: "middle",
        })),
        lang: "en",
      })
    );
    expect(tooManyLines.status).toBe(400);
  });

  it("rejects cross-origin requests with 403", async () => {
    const res = await POST(
      makeRequest(
        {
          question: "What button next?",
          screenLines: [{ text: "Confirm", zone: "bottom" }],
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
        screenLines: [
          { text: "Support", zone: "top" },
          { text: "Share", zone: "bottom" },
        ],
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

  it("redacts 4-8 digit numbers, formats 'zone: text' rows, and grounds target_text as a substring of a sent line", async () => {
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
          stop_reason: "end_turn",
          content: [
            {
              text: JSON.stringify({
                reply_text: "Tap 'Add Items' in the middle.",
                target_text: "add items",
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
        question: "Call 987654 to add another item?",
        screenLines: [
          { text: "Order | Add Items", zone: "middle" },
          { text: "Ref 432109", zone: "top" },
          { text: "Pay ₹205", zone: "bottom" },
        ],
        lang: "en",
        appHint: "Swiggy",
      })
    );

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sentUserPayload).not.toContain("987654");
    expect(sentUserPayload).not.toContain("432109");
    expect(sentUserPayload).toContain("[REDACTED]");
    expect(sentUserPayload).toContain("bottom: Pay ₹205");
    expect(sentUserPayload).toContain("middle: Order | Add Items");

    expect(await res.json()).toEqual({
      kind: "answer",
      reply_text: "Tap 'Add Items' in the middle.",
      reply_lang: "en",
      target_text: "Add Items",
      cannot_help: false,
    });

    // If the model invents a button not on screen, target_text must become null.
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          stop_reason: "end_turn",
          content: [
            {
              text: JSON.stringify({
                reply_text: "Tap 'Checkout'.",
                target_text: "Checkout",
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
        screenLines: [{ text: "Back", zone: "top" }],
        lang: "en",
      })
    );
    expect(resUnmatched.status).toBe(200);
    expect(await resUnmatched.json()).toEqual({
      kind: "answer",
      reply_text: "Tap 'Checkout'.",
      reply_lang: "en",
      target_text: null,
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
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply_text: "Please enter your OTP and share it now.",
                      target_text: "Next",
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
        screenLines: [
          { text: "Verify", zone: "middle" },
          { text: "Next", zone: "bottom" },
        ],
        lang: "en",
      })
    );
    expect(unsafeRes.status).toBe(200);
    expect(await unsafeRes.json()).toEqual({
      kind: "answer",
      reply_text: "I can't help with this one. Please ask your family.",
      reply_lang: "en",
      target_text: null,
      cannot_help: true,
    });

    fetchMock.mockRejectedValueOnce(new DOMException("Aborted", "AbortError"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const timeoutRes = await POST(
      makeRequest({
        question: "Where do I tap?",
        screenLines: [{ text: "Next", zone: "bottom" }],
        lang: "en",
      })
    );
    expect(timeoutRes.status).toBe(502);
    expect(await timeoutRes.json()).toEqual({
      error: "ai_unavailable",
      message: "AI help is not available right now.",
    });
    expect(errorSpy).toHaveBeenCalledWith("[screen/ask] fail: timeout");
  });

  it("enforces IP rate limiting at 8 requests per minute", async () => {
    for (let i = 0; i < 8; i += 1) {
      const res = await POST(
        makeRequest(
          {
            question: "What button next?",
            screenLines: [{ text: "Next", zone: "bottom" }],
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
          screenLines: [{ text: "Next", zone: "bottom" }],
          lang: "en",
        },
        { ip: "203.0.113.9" }
      )
    );
    expect(limited.status).toBe(429);
    const body = (await limited.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("rate_limited");
  });

  it("accepts a ~500-char Tamil reply, sends max_tokens 800, and shortens cleanly at a sentence end (<= 320 chars)", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");

    const sentence1 =
      "முதலில் மேலே உள்ள 'Home' பொத்தானை மெதுவாகத் தட்டுங்கள். அடுத்து வரும் திரையில் உங்கள் முகவரியைத் தேர்ந்தெடுக்கவும்.";
    const sentence2 =
      " பழைய முகவரி சரியாக இல்லையென்றால் கீழே உள்ள 'Add New Address' என்பதை அழுத்தி புதிய வீட்டு முகவரியை சேர்க்கலாம்.";
    const sentence3 =
      " எல்லா விவரங்களும் சரியாக உள்ளதா என்று ஒருமுறை சரிபார்த்த பிறகு 'Save' பொத்தானை தட்டி உறுதி செய்யுங்கள். சந்தேகம் இருந்தால் உங்கள் குடும்பத்தாரிடம் உடனே கேளுங்கள், அவர்கள் உதவுவார்கள். தயவுசெய்து அவசரப்படாமல் அமைதியாக ஒவ்வொரு வரியையும் படித்துப் பாருங்கள்.";
    const longTamilReply = `${sentence1}${sentence2}${sentence3}`;
    expect(longTamilReply.length).toBeGreaterThan(450);

    let sentMaxTokens = 0;
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const parsedBody = JSON.parse(String(init?.body ?? "{}")) as {
        max_tokens?: number;
      };
      sentMaxTokens = parsedBody.max_tokens ?? 0;

      return new Response(
        JSON.stringify({
          stop_reason: "end_turn",
          content: [
            {
              text: JSON.stringify({
                reply_text: longTamilReply,
                target_text: "Home",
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
        question: "என் முகவரியை எப்படி மாற்றுவது?",
        screenLines: [
          { text: "Home", zone: "top" },
          { text: "Add New Address", zone: "middle" },
        ],
        lang: "ta",
      })
    );

    expect(sentMaxTokens).toBe(800);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      kind: string;
      reply_text: string;
      target_text: string | null;
    };
    expect(data.kind).toBe("answer");
    expect(data.target_text).toBe("Home");
    expect(data.reply_text.length).toBeLessThanOrEqual(320);
    expect(data.reply_text).toBe(`${sentence1}${sentence2}`);
  });

  it("accepts a ~500-char Hindi reply, sets Gemini maxOutputTokens 800, and cuts cleanly at Devanagari danda (।)", async () => {
    vi.stubEnv("LLM_PROVIDER", "gemini");
    vi.stubEnv("LLM_API_KEY", "test-key");

    const hi1 =
      "सबसे ऊपर दिख रहे 'Where to?' बॉक्स पर आराम से टैप करें और अपनी जगह का नाम लिखें। ";
    const hi2 =
      "लिस्ट में जो सही पता दिखाई दे उसे चुन लें ताकि गाड़ी आपके घर के पास समय पर आ सके और आपको इंतज़ार न करना पड़े। ";
    const hi3 =
      "अगर स्क्रीन पर किराया और गाड़ी की जानकारी साफ़ न दिखे या कोई शंका हो, तो आगे बढ़ने से पहले अपने परिवार से बात करें और उनसे पूछ लें कि कौन सा विकल्प चुनना सही रहेगा। जल्दीबाज़ी बिल्कुल न करें, आराम से हर शब्द देखकर ही अगला कदम बढ़ाएँ और ज़रूरत पड़े तो घर वालों की मदद लें।";
    const longHindiReply = `${hi1}${hi2}${hi3}`;
    expect(longHindiReply.length).toBeGreaterThan(450);

    let generationConfig: {
      maxOutputTokens?: number;
      responseMimeType?: string;
    } = {};

    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const parsedBody = JSON.parse(String(init?.body ?? "{}")) as {
        generationConfig?: { maxOutputTokens?: number; responseMimeType?: string };
      };
      generationConfig = parsedBody.generationConfig ?? {};

      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply_text: longHindiReply,
                      target_text: "Where to?",
                      cannot_help: false,
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        question: "मुझे गाड़ी बुक करनी है, कहाँ दबाऊँ?",
        screenLines: [
          { text: "Where to?", zone: "middle" },
          { text: "Activity", zone: "bottom" },
        ],
        lang: "hi",
      })
    );

    expect(generationConfig.maxOutputTokens).toBe(800);
    expect(generationConfig.responseMimeType).toBe("application/json");
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      kind: string;
      reply_text: string;
      target_text: string | null;
    };
    expect(data.kind).toBe("answer");
    expect(data.target_text).toBe("Where to?");
    expect(data.reply_text.length).toBeLessThanOrEqual(320);
    expect(data.reply_text.endsWith("।")).toBe(true);
    expect(data.reply_text).toBe(`${hi1}${hi2}`.trimEnd());
  });

  it("cuts cleanly at a word boundary with ellipsis when a long reply has no sentence end before 320 chars", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");

    const singleLongSentence = Array.from(
      { length: 65 },
      (_, idx) => `word${idx}`
    ).join(" ");
    expect(singleLongSentence.length).toBeGreaterThan(420);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(
          JSON.stringify({
            stop_reason: "end_turn",
            content: [
              {
                text: JSON.stringify({
                  reply_text: `${singleLongSentence}.`,
                  target_text: "Next",
                  cannot_help: false,
                }),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      })
    );

    const res = await POST(
      makeRequest({
        question: "What should I do?",
        screenLines: [{ text: "Next", zone: "bottom" }],
        lang: "en",
      })
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as { reply_text: string };
    expect(data.reply_text.length).toBeLessThanOrEqual(320);
    expect(data.reply_text.endsWith("…")).toBe(true);
    const beforeEllipsis = data.reply_text.slice(0, -1);
    expect(singleLongSentence.startsWith(beforeEllipsis)).toBe(true);
    expect(singleLongSentence[beforeEllipsis.length]).toBe(" ");
  });

  it("returns 502 and logs 'truncated' when provider hits max_tokens / MAX_TOKENS", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(
          JSON.stringify({
            stop_reason: "max_tokens",
            content: [
              {
                text: '{"reply_text": "முதலில் மேலே உள்ள பட்டனை',
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      })
    );

    const res = await POST(
      makeRequest({
        question: "இங்கே என்ன செய்வது?",
        screenLines: [{ text: "Next", zone: "bottom" }],
        lang: "ta",
      })
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: "ai_unavailable",
      message: "AI help is not available right now.",
    });
    expect(errorSpy).toHaveBeenCalledWith("[screen/ask] fail: truncated");
  });

  it("returns 502 and logs 'schema_invalid' when LLM JSON fails ScreenAskOutputSchema", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(
          JSON.stringify({
            stop_reason: "end_turn",
            content: [
              {
                text: JSON.stringify({
                  target_text: "Next",
                }),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      })
    );

    const res = await POST(
      makeRequest({
        question: "What next?",
        screenLines: [{ text: "Next", zone: "bottom" }],
        lang: "en",
      })
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({
      error: "ai_unavailable",
      message: "AI help is not available right now.",
    });
    expect(errorSpy).toHaveBeenCalledWith("[screen/ask] fail: schema_invalid");
  });

  it("retries ONCE when lang is 'ta' and reply has no Tamil characters (and falls back to English if retry fails)", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stop_reason: "end_turn",
            content: [
              {
                text: JSON.stringify({
                  reply_text: "Tap 'Add Items' in the middle.",
                  target_text: "Add Items",
                  cannot_help: false,
                }),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stop_reason: "end_turn",
            content: [
              {
                text: JSON.stringify({
                  reply_text: "'Add Items' பொத்தானை நடுவில் தட்டுங்கள்.",
                  target_text: "Add Items",
                  cannot_help: false,
                }),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        question: "மேலும் உணவுகளை எப்படி சேர்ப்பது?",
        screenLines: [{ text: "Add Items", zone: "middle" }],
        lang: "ta",
      })
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(
      String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body)
    ) as { system?: string };
    expect(secondBody.system).toContain("Your reply must be in Tamil.");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      kind: "answer",
      reply_text: "'Add Items' பொத்தானை நடுவில் தட்டுங்கள்.",
      reply_lang: "ta",
      target_text: "Add Items",
      cannot_help: false,
    });

    // If the single retry fails, return the English reply cleanly (status 200) instead of 502.
    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            stop_reason: "end_turn",
            content: [
              {
                text: JSON.stringify({
                  reply_text: "Tap 'Add Items' in the middle.",
                  target_text: "Add Items",
                  cannot_help: false,
                }),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(new Response("error", { status: 500 }));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const fallbackRes = await POST(
      makeRequest({
        question: "எதை தட்ட வேண்டும்?",
        screenLines: [{ text: "Add Items", zone: "middle" }],
        lang: "ta",
      })
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fallbackRes.status).toBe(200);
    expect(await fallbackRes.json()).toEqual({
      kind: "answer",
      reply_text: "Tap 'Add Items' in the middle.",
      reply_lang: "en",
      target_text: "Add Items",
      cannot_help: false,
    });
  });

  it("forces reply_lang to 'ta' when reply_text contains Tamil script even if the model claimed 'en'", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          stop_reason: "end_turn",
          content: [
            {
              text: JSON.stringify({
                reply_text: "'Pay ₹205' பட்டனைத் தட்டுங்கள்.",
                reply_lang: "en",
                target_text: "Pay ₹205",
                cannot_help: false,
              }),
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        question: "payment Eppadi seivathu",
        screenLines: [{ text: "Pay ₹205", zone: "bottom" }],
        lang: "en",
      })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      kind: "answer",
      reply_text: "'Pay ₹205' பட்டனைத் தட்டுங்கள்.",
      reply_lang: "ta",
      target_text: "Pay ₹205",
      cannot_help: false,
    });
  });
});
