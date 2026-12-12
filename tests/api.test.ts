// @vitest-environment node
/**
 * Unit tests for /api/health, /api/status, /api/stt, and /api/tts routes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getStatus } from "@/app/api/status/route";
import { POST as postStt } from "@/app/api/stt/route";
import { POST as postTts } from "@/app/api/tts/route";
import { POST as postVision } from "@/app/api/vision/route";
import { clearTtsCache } from "@/lib/ttsCache";

describe("Speech & status API routes", () => {
  const originalSarvamKey = process.env.SARVAM_API_KEY;
  const originalLlmKey = process.env.LLM_API_KEY;
  const originalLlmProvider = process.env.LLM_PROVIDER;
  const originalAllowCloudVision = process.env.ALLOW_CLOUD_VISION;

  beforeEach(() => {
    delete process.env.SARVAM_API_KEY;
    delete process.env.LLM_API_KEY;
    delete process.env.LLM_PROVIDER;
    delete process.env.ALLOW_CLOUD_VISION;
    clearTtsCache();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    if (originalSarvamKey !== undefined) {
      process.env.SARVAM_API_KEY = originalSarvamKey;
    } else {
      delete process.env.SARVAM_API_KEY;
    }
    if (originalLlmKey !== undefined) {
      process.env.LLM_API_KEY = originalLlmKey;
    } else {
      delete process.env.LLM_API_KEY;
    }
    if (originalLlmProvider !== undefined) {
      process.env.LLM_PROVIDER = originalLlmProvider;
    } else {
      delete process.env.LLM_PROVIDER;
    }
    if (originalAllowCloudVision !== undefined) {
      process.env.ALLOW_CLOUD_VISION = originalAllowCloudVision;
    } else {
      delete process.env.ALLOW_CLOUD_VISION;
    }
  });

  it("GET /api/health returns { ok: true, db: 'not_configured' } without DATABASE_URL", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: "not_configured" });
  });

  it("GET /api/status returns { sarvam, llm, vision, db, dbLatencyMs } and never leaks keys", async () => {
    const res1 = await getStatus();
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({
      sarvam: false,
      llm: false,
      vision: false,
      db: "not_configured",
      dbLatencyMs: null,
    });

    process.env.SARVAM_API_KEY = "secret-sarvam-test-key";
    process.env.LLM_PROVIDER = "gemini";
    process.env.LLM_API_KEY = "secret-llm-test-key";
    const res2 = await getStatus();
    expect(res2.status).toBe(200);
    const bodyText = await res2.text();
    expect(JSON.parse(bodyText)).toEqual({
      sarvam: true,
      llm: true,
      vision: true,
      db: "not_configured",
      dbLatencyMs: null,
    });
    expect(bodyText).not.toContain("secret-sarvam-test-key");
    expect(bodyText).not.toContain("secret-llm-test-key");
  });

  it("POST /api/stt and /api/tts return 501 { error: 'key not set' } when SARVAM_API_KEY is missing", async () => {
    const sttForm = new FormData();
    sttForm.append("file", new Blob(["audio"], { type: "audio/webm" }), "a.webm");
    const sttRes = await postStt(
      new Request("http://localhost/api/stt", { method: "POST", body: sttForm })
    );
    expect(sttRes.status).toBe(501);
    expect(await sttRes.json()).toEqual({ error: "key not set" });

    const ttsRes = await postTts(
      new Request("http://localhost/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Tap Add address", lang: "en" }),
      })
    );
    expect(ttsRes.status).toBe(501);
    expect(await ttsRes.json()).toEqual({ error: "key not set" });
  });

  it("POST /api/stt calls Saaras with automatic detection + codemix and redacts 4-8 digit numbers", async () => {
    process.env.SARVAM_API_KEY = "secret-sarvam-test-key";

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          request_id: "req_1",
          transcript: "My OTP is 482910 address maathanum",
          language_code: "ta-IN",
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const form = new FormData();
    form.append("file", new Blob(["audio"], { type: "audio/webm" }), "a.webm");

    const res = await postStt(
      new Request("http://localhost/api/stt", { method: "POST", body: form })
    );
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data).toEqual({
      text: "My OTP is [REDACTED] address maathanum",
      confidence: 0.9,
      detectedLang: "ta",
    });
    expect(data.text).not.toContain("482910");

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const sentForm = init.body as FormData;
    expect(sentForm.get("model")).toBe("saaras:v4");
    expect(sentForm.get("mode")).toBe("codemix");
    expect(sentForm.get("language_code")).toBe("unknown");
  });

  it("POST /api/stt returns 502 on upstream failure or 8-second timeout", async () => {
    process.env.SARVAM_API_KEY = "secret-sarvam-test-key";
    vi.useFakeTimers();

    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const form = new FormData();
    form.append("file", new Blob(["audio"], { type: "audio/webm" }), "a.webm");

    const resPromise = postStt(
      new Request("http://localhost/api/stt", { method: "POST", body: form })
    );
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    await vi.advanceTimersByTimeAsync(8100);
    const res = await resPromise;

    expect(res.status).toBe(502);
    expect(await res.json()).toHaveProperty("error");
  });

  it("POST /api/tts returns 413 for text > 500 chars and POST /api/stt returns 413 for audio > 1 MB", async () => {
    process.env.SARVAM_API_KEY = "secret-sarvam-test-key";

    const longTtsRes = await postTts(
      new Request("http://localhost/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "a".repeat(501), lang: "en" }),
      })
    );
    expect(longTtsRes.status).toBe(413);

    const bigAudio = new Uint8Array(1 * 1024 * 1024 + 10);
    const sttForm = new FormData();
    sttForm.append(
      "file",
      new Blob([bigAudio], { type: "audio/webm" }),
      "big.webm"
    );
    const bigSttRes = await postStt(
      new Request("http://localhost/api/stt", { method: "POST", body: sttForm })
    );
    expect(bigSttRes.status).toBe(413);
  });

  it("POST /api/stt logs only status code and Sarvam error message on non-200 response", async () => {
    process.env.SARVAM_API_KEY = "secret-sarvam-test-key";
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { message: "Unsupported audio encoding" },
          }),
          { status: 422 }
        )
      )
    );

    const form = new FormData();
    form.append(
      "file",
      new Blob(["SENSITIVE_AUDIO_BYTES"], { type: "audio/webm;codecs=opus" }),
      "a.webm"
    );

    const res = await postStt(
      new Request("http://localhost/api/stt", { method: "POST", body: form })
    );
    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: string; upstreamStatus?: number };
    expect(body.upstreamStatus).toBe(422);

    expect(errSpy).toHaveBeenCalledTimes(1);
    const logged = String(errSpy.mock.calls[0]?.[0] ?? "");
    expect(logged).toContain("422");
    expect(logged).toContain("Unsupported audio encoding");
    expect(logged).not.toContain("SENSITIVE_AUDIO_BYTES");
    expect(logged).not.toContain("secret-sarvam-test-key");
  });

  it("POST /api/tts calls Bulbul with warm speaker + pace 0.85, caches by text+lang hash, and returns 502 on error", async () => {
    process.env.SARVAM_API_KEY = "secret-sarvam-test-key";

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          request_id: "req_2",
          audios: ["UklGRg=="],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const req1 = new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Never share 1234", lang: "hi" }),
    });
    const res1 = await postTts(req1);
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({
      audioBase64: "UklGRg==",
      mimeType: "audio/wav",
      cached: false,
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const sentPayload = JSON.parse(String(init.body));
    expect(sentPayload.language_code).toBe("hi-IN");
    expect(sentPayload.model).toBe("bulbul:v3");
    expect(sentPayload.speaker).toBe("priya");
    expect(sentPayload.pace).toBe(0.85);
    expect(sentPayload.text).toBe("Never share [REDACTED]");

    // Second identical call hits in-memory cache (fetch not called again)
    const req2 = new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Never share 1234", lang: "hi" }),
    });
    const res2 = await postTts(req2);
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({
      audioBase64: "UklGRg==",
      mimeType: "audio/wav",
      cached: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Different text + upstream 500 -> returns 502
    fetchMock.mockResolvedValueOnce(new Response("down", { status: 500 }));
    const req3 = new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Fresh line", lang: "ta" }),
    });
    const res3 = await postTts(req3);
    expect(res3.status).toBe(502);
  });

  it("POST /api/vision returns 404 by default unless ALLOW_CLOUD_VISION=true, then enforces key/type/size/zod/redact", async () => {
    const disabledForm = new FormData();
    disabledForm.append(
      "image",
      new Blob(["pngbytes"], { type: "image/png" }),
      "screen.png"
    );
    const disabledRes = await postVision(
      new Request("http://localhost/api/vision", {
        method: "POST",
        body: disabledForm,
      })
    );
    expect(disabledRes.status).toBe(404);

    process.env.ALLOW_CLOUD_VISION = "true";

    const formNoKey = new FormData();
    formNoKey.append(
      "image",
      new Blob(["pngbytes"], { type: "image/png" }),
      "screen.png"
    );
    const noKeyRes = await postVision(
      new Request("http://localhost/api/vision", {
        method: "POST",
        body: formNoKey,
      })
    );
    expect(noKeyRes.status).toBe(501);

    process.env.LLM_PROVIDER = "gemini";
    process.env.LLM_API_KEY = "secret-llm-test-key";

    const badTypeForm = new FormData();
    badTypeForm.append(
      "image",
      new Blob(["txt"], { type: "text/plain" }),
      "notes.txt"
    );
    const badTypeRes = await postVision(
      new Request("http://localhost/api/vision", {
        method: "POST",
        body: badTypeForm,
      })
    );
    expect(badTypeRes.status).toBe(400);

    const bigBytes = new Uint8Array(2 * 1024 * 1024 + 10);
    const bigForm = new FormData();
    bigForm.append(
      "image",
      new Blob([bigBytes], { type: "image/png" }),
      "big.png"
    );
    const bigRes = await postVision(
      new Request("http://localhost/api/vision", {
        method: "POST",
        body: bigForm,
      })
    );
    expect(bigRes.status).toBe(413);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        visible_words: [
                          "Select a location",
                          "Home",
                          "Work",
                          "Add address",
                          "OTP 482910",
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
    );

    const validForm = new FormData();
    validForm.append(
      "image",
      new Blob(["pngdata"], { type: "image/png" }),
      "screen.png"
    );
    const validRes = await postVision(
      new Request("http://localhost/api/vision", {
        method: "POST",
        body: validForm,
      })
    );
    expect(validRes.status).toBe(200);
    const data = await validRes.json();
    expect(data.visible_words).toEqual([
      "Select a location",
      "Home",
      "Work",
      "Add address",
      "OTP [REDACTED]",
    ]);
  });
});
