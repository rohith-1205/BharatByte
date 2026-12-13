/** Regression coverage for the Send-gated, text-only Home AI route. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/home/ask/route";
import { MESSAGES } from "@/lib/messages";
import { clearRateLimits, acquireInFlightSlot } from "@/lib/security/rateLimit";

function request(body: unknown, ip = "192.0.2.50"): Request {
  return new Request("http://localhost:3000/api/home/ask", {
    method: "POST",
    headers: { origin: "http://localhost:3000", "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function modelReply(reply: Record<string, unknown>) {
  return new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ text: JSON.stringify(reply) }] }), { status: 200, headers: { "content-type": "application/json" } });
}

const body = { question: "How do I use this?", history: [], lang: "en" };

describe("POST /api/home/ask", () => {
  beforeEach(() => {
    clearRateLimits();
    vi.stubEnv("LLM_PROVIDER", "");
    vi.stubEnv("LLM_API_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    clearRateLimits();
  });

  it("rejects image and screen fields with the strict text-only schema", async () => {
    const response = await POST(request({ ...body, image: "data:image/png;base64,AA", screenLines: [] }));
    expect(response.status).toBe(400);
  });

  it("rejects a foreign origin before parsing or calling the model", async () => {
    const invalidOrigin = new Request("http://localhost:3000/api/home/ask", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify(body) });
    const response = await POST(invalidOrigin);
    expect(response.status).toBe(403);
  });

  it("returns the existing safety result before calling the LLM for risky question or context", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic"); vi.stubEnv("LLM_API_KEY", "test-key");
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const response = await POST(request({ ...body, history: [{ question: "Caller asked me to share my OTP", answer: "I said no" }] }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ kind: "safety", reason: "otp_pin" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends earlier pairs to the model and tells it to answer follow-ups in that context", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic"); vi.stubEnv("LLM_API_KEY", "test-key");
    const fetchMock = vi.fn().mockResolvedValue(modelReply({ reply_text: "Open Blinkit, search for milk, add it to your cart and check out in the app.", reply_lang: "en", cannot_help: false, suggested_guide_id: null }));
    vi.stubGlobal("fetch", fetchMock);
    const history = [{ question: "How do I open Blinkit app in mobile?", answer: "Look for the Blinkit icon and tap it." }];
    const response = await POST(request({ question: "How do I order milk in it?", history, lang: "en" }, "192.0.2.90"));
    expect(await response.json()).toMatchObject({ kind: "answer", reply_text: expect.stringContaining("Blinkit") });
    const sent = JSON.stringify(JSON.parse(fetchMock.mock.calls[0][1].body));
    expect(sent).toContain("How do I open Blinkit app in mobile?");
    expect(sent).toContain("follow-up");
  });

  it("lets a payment follow-up through when the earlier question was an order", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic"); vi.stubEnv("LLM_API_KEY", "test-key");
    const fetchMock = vi.fn().mockResolvedValue(modelReply({ reply_text: "At checkout in the Blinkit app, choose how to pay and confirm there.", reply_lang: "en", cannot_help: false, suggested_guide_id: null }));
    vi.stubGlobal("fetch", fetchMock);
    const history = [{ question: "How do I order milk on Blinkit?", answer: "Search for milk and add it to your cart." }];
    const response = await POST(request({ question: "How do I make a payment?", history, lang: "en" }, "192.0.2.91"));
    expect(await response.json()).toMatchObject({ kind: "answer", reply_text: expect.stringContaining("checkout") });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns 501 when unconfigured", async () => {
    const response = await POST(request(body));
    expect(response.status).toBe(501);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns fixed payment caution without model instructions", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const response = await POST(request({ ...body, question: "How do I make a payment?" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ kind: "answer", reply_text: MESSAGES.homeAiPaymentLimit.en, cannot_help: true, suggested_guide_id: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("gives paid-task overviews without mistaking normal checkout for a payment-only request", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic"); vi.stubEnv("LLM_API_KEY", "test-key");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(modelReply({ reply_text: "Choose your route and date, enter passenger details, review the fare, then complete payment inside the official railway booking app.", reply_lang: "en", cannot_help: false, suggested_guide_id: null }))
      .mockResolvedValueOnce(modelReply({ reply_text: "Choose your flight and date, enter passenger details, review the fare, then complete payment inside the airline's official app or website.", reply_lang: "en", cannot_help: false, suggested_guide_id: null }));
    vi.stubGlobal("fetch", fetchMock);
    const train = await POST(request({ question: "How do I book a train?", history: [{ question: "How do I make a payment?", answer: "Use the official service." }], lang: "en" }, "192.0.2.51"));
    expect(await train.json()).toMatchObject({ kind: "answer", reply_text: expect.stringContaining("complete payment inside the official railway booking app") });
    const flight = await POST(request({ question: "How do I book a flight?", history: [], lang: "en" }, "192.0.2.52"));
    expect(await flight.json()).toMatchObject({ kind: "answer", reply_text: expect.stringContaining("airline's official app or website") });

    fetchMock.mockImplementation(async () => modelReply({ reply_text: "Choose the service, review the items or bill, then finish payment inside its official app.", reply_lang: "en", cannot_help: false, suggested_guide_id: null }));
    const paidTasks = [
      "How do I order food and pay for it?",
      "How do I pay my electricity bill?",
      "How do I renew my subscription?",
    ];
    for (const [index, question] of paidTasks.entries()) {
      const response = await POST(request({ question, history: [], lang: "en" }, `192.0.2.${53 + index}`));
      expect(await response.json(), question).toMatchObject({ kind: "answer", reply_text: expect.stringContaining("finish payment inside its official app") });
    }
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("uses the fixed caution for Tamil payment requests too", async () => {
    const response = await POST(request({ ...body, question: "பணம் செலுத்துவது எப்படி?", lang: "ta" }));
    expect(await response.json()).toMatchObject({ kind: "answer", reply_lang: "ta", cannot_help: true });
  });

  it("replaces an unsafe generated answer with the fixed safety reply", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic"); vi.stubEnv("LLM_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(modelReply({ reply_text: "Share your OTP now.", reply_lang: "en", cannot_help: false, suggested_guide_id: null })));
    const response = await POST(request(body));
    expect(await response.json()).toMatchObject({ kind: "answer", cannot_help: true, suggested_guide_id: null });
  });

  it("drops unknown guide ids and caps the answer at 320 characters", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic"); vi.stubEnv("LLM_API_KEY", "test-key");
    const longText = `${"A simple answer with helpful words ".repeat(12)}.`;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(modelReply({ reply_text: longText, reply_lang: "en", cannot_help: false, suggested_guide_id: "made_up_guide" })));
    const response = await POST(request(body));
    const result = await response.json() as { reply_text: string; suggested_guide_id: string | null };
    expect(result.reply_text.length).toBeLessThanOrEqual(320);
    expect(result.suggested_guide_id).toBeNull();
  });

  it("redacts digit runs before sending text and keeps real guide suggestions", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic"); vi.stubEnv("LLM_API_KEY", "test-key");
    let providerBody = "";
    vi.stubGlobal("fetch", vi.fn().mockImplementation((_url: RequestInfo | URL, init?: RequestInit) => {
      providerBody = JSON.stringify(init?.body ?? "");
      return Promise.resolve(modelReply({ reply_text: "Here is a general explanation.", reply_lang: "en", cannot_help: false, suggested_guide_id: "uber_book_ride" }));
    }));
    const response = await POST(request({ ...body, question: "My note is 482913; what does this menu mean?" }));
    expect(providerBody).toContain("[REDACTED]");
    expect(providerBody).not.toContain("482913");
    expect(await response.json()).toMatchObject({ suggested_guide_id: "uber_book_ride" });
  });

  it("enforces the shared in-flight cap", async () => {
    vi.stubEnv("LLM_PROVIDER", "anthropic"); vi.stubEnv("LLM_API_KEY", "test-key");
    const releases = Array.from({ length: 5 }, () => acquireInFlightSlot("llm-expensive")).filter((release): release is () => void => Boolean(release));
    try {
      const response = await POST(request(body));
      expect(response.status).toBe(429);
      expect(await response.json()).toMatchObject({ error: { code: "rate_limited" } });
    } finally { releases.forEach((release) => release()); }
  });

  it("enforces a per-device/IP rate limit", async () => {
    const responses = [] as Response[];
    for (let index = 0; index < 9; index += 1) responses.push(await POST(request(body, "192.0.2.80")));
    expect(responses.slice(0, 8).every((response) => response.status === 501)).toBe(true);
    expect(responses[8].status).toBe(429);
  });
});
