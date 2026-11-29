// @vitest-environment node
/**
 * Unit tests for /api/status, /api/stt, and /api/tts routes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getStatus } from "@/app/api/status/route";
import { POST as postStt } from "@/app/api/stt/route";
import { POST as postTts } from "@/app/api/tts/route";

describe("Speech & status API routes", () => {
  const originalSarvamKey = process.env.SARVAM_API_KEY;

  beforeEach(() => {
    delete process.env.SARVAM_API_KEY;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalSarvamKey !== undefined) {
      process.env.SARVAM_API_KEY = originalSarvamKey;
    } else {
      delete process.env.SARVAM_API_KEY;
    }
  });

  it("GET /api/health returns { ok: true }", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("GET /api/status returns { sarvam: false } when key is missing and never leaks key", async () => {
    const res1 = await getStatus();
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({ sarvam: false });

    process.env.SARVAM_API_KEY = "secret-sarvam-test-key";
    const res2 = await getStatus();
    expect(res2.status).toBe(200);
    const bodyText = await res2.text();
    expect(JSON.parse(bodyText)).toEqual({ sarvam: true });
    expect(bodyText).not.toContain("secret-sarvam-test-key");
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

  it("POST /api/stt calls Sarvam Saaras and redacts 4-8 digit numbers before returning", async () => {
    process.env.SARVAM_API_KEY = "secret-sarvam-test-key";

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          request_id: "req_1",
          transcript: "My OTP is 482910 please check",
          language_code: "en-IN",
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const form = new FormData();
    form.append("file", new Blob(["audio"], { type: "audio/webm" }), "a.webm");
    form.append("language_code", "en-IN");

    const res = await postStt(
      new Request("http://localhost/api/stt", { method: "POST", body: form })
    );
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.transcript).toBe("My OTP is [REDACTED] please check");
    expect(data.transcript).not.toContain("482910");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.sarvam.ai/speech-to-text",
      expect.objectContaining({
        method: "POST",
        headers: { "api-subscription-key": "secret-sarvam-test-key" },
      })
    );
  });

  it("POST /api/tts calls Sarvam Bulbul with pace 0.85 and redacts digits", async () => {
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

    const res = await postTts(
      new Request("http://localhost/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Never share 1234", lang: "hi" }),
      })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      audioBase64: "UklGRg==",
      mimeType: "audio/wav",
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const sentPayload = JSON.parse(String(init.body));
    expect(sentPayload.language_code).toBe("hi-IN");
    expect(sentPayload.pace).toBe(0.85);
    expect(sentPayload.text).toBe("Never share [REDACTED]");
  });
});
