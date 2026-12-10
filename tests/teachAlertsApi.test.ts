// @vitest-environment node
/**
 * Server tests for "teach" alerts (POST/GET /api/alerts) and the
 * "Draft steps with AI" mode of POST /api/guides/compile, using real Drizzle
 * migrations against in-memory PGlite. Covers: request_text required for teach,
 * server-side redaction, safety refusal, other kinds rejecting request text,
 * summary template, 60s duplicate rule, ownership, and rate limits.
 */
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postAlertSeen } from "@/app/api/alerts/[id]/seen/route";
import { GET as getAlerts, POST as postAlert } from "@/app/api/alerts/route";
import { POST as postCompile } from "@/app/api/guides/compile/route";
import { POST as postElder } from "@/app/api/family/elders/route";
import { POST as postFamily } from "@/app/api/family/route";
import { POST as postPairClaim } from "@/app/api/pair/claim/route";
import { POST as postPair } from "@/app/api/pair/route";
import { setTestDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { clearRateLimits } from "@/lib/security/rateLimit";
import {
  cleanTeachRequestText,
  prepareTeachRequestText,
} from "@/lib/teachRequest";

const ORIGIN = "http://localhost:3000";

function extractCookie(setCookieHeader: string | null, name: string): string {
  const match = setCookieHeader?.match(new RegExp(`${name}=([^;]+)`));
  expect(match?.[1]).toBeTruthy();
  return decodeURIComponent(match![1]);
}

function makePost(url: string, body: unknown, cookieHeader?: string): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    origin: ORIGIN,
  };
  if (cookieHeader) headers.cookie = cookieHeader;
  return new Request(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

/** Creates a family + elder and pairs the elder phone; returns both cookies. */
async function setupPairedElder(familyName: string, elderName: string) {
  const famRes = await postFamily(
    makePost(`${ORIGIN}/api/family`, { name: familyName }),
  );
  const familyCookie = `bb_family=${encodeURIComponent(
    extractCookie(famRes.headers.get("set-cookie"), "bb_family"),
  )}`;

  const elderRes = await postElder(
    makePost(
      `${ORIGIN}/api/family/elders`,
      { displayName: elderName, language: "ta" },
      familyCookie,
    ),
  );
  const { id: elderId } = (await elderRes.json()) as { id: string };

  const pairRes = await postPair(
    makePost(`${ORIGIN}/api/pair`, { elderId }, familyCookie),
  );
  const { wordCode } = (await pairRes.json()) as { wordCode: string };

  const claimRes = await postPairClaim(
    makePost(`${ORIGIN}/api/pair/claim`, { wordCode }),
  );
  const elderCookie = `bb_elder=${encodeURIComponent(
    extractCookie(claimRes.headers.get("set-cookie"), "bb_elder"),
  )}`;

  return { familyCookie, elderCookie, elderId };
}

async function listAlerts(familyCookie: string) {
  const res = await getAlerts(
    new Request(`${ORIGIN}/api/alerts`, { headers: { cookie: familyCookie } }),
  );
  return (await res.json()) as Array<{
    id: string;
    kind: string;
    elderId?: string;
    requestText?: string;
    summary: string;
    seen: boolean;
  }>;
}

describe("Teach request helper (lib/teachRequest.ts)", () => {
  it("redacts digits, tidies spaces and trims to 80 characters", () => {
    expect(cleanTeachRequestText("  pay   bill 98765432 ")).toBe(
      "pay bill [REDACTED]",
    );
    expect(cleanTeachRequestText("a".repeat(120))).toHaveLength(80);
  });

  it("refuses requests that match a safety rule", () => {
    expect(prepareTeachRequestText("someone is asking for my OTP")).toBeNull();
    expect(prepareTeachRequestText("   ")).toBeNull();
    expect(prepareTeachRequestText("book a train ticket")).toBe(
      "book a train ticket",
    );
  });
});

describe("Teach alerts API (/api/alerts kind: teach)", () => {
  let pglite: PGlite;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(async () => {
    delete process.env.DATABASE_URL;
    clearRateLimits();
    pglite = new PGlite();
    const db = drizzle(pglite, { schema });
    await migrate(db, {
      migrationsFolder: path.join(process.cwd(), "drizzle"),
    });
    setTestDb(db);
  });

  afterEach(async () => {
    setTestDb(null);
    await pglite.close();
    clearRateLimits();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    if (originalDatabaseUrl !== undefined) {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
  });

  it("requires request_text, redacts it on the server and uses the summary template", async () => {
    const { familyCookie, elderCookie, elderId } = await setupPairedElder(
      "Kumar Family",
      "Amma",
    );

    // Missing requestText -> rejected
    const missing = await postAlert(
      makePost(`${ORIGIN}/api/alerts`, { kind: "teach" }, elderCookie),
    );
    expect(missing.status).toBe(400);

    // Digits are redacted again on the server
    const created = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        { kind: "teach", requestText: "  book train   ticket 98765432 " },
        elderCookie,
      ),
    );
    expect(created.status).toBe(201);

    const list = await listAlerts(familyCookie);
    expect(list).toHaveLength(1);
    expect(list[0].kind).toBe("teach");
    expect(list[0].elderId).toBe(elderId);
    expect(list[0].requestText).toBe("book train ticket [REDACTED]");
    expect(list[0].summary).toBe(
      'Amma wants to learn: "book train ticket [REDACTED]"',
    );
    expect(JSON.stringify(list)).not.toContain("98765432");
  });

  it("accepts exact Tamil teach alert and 80-char Tamil/Hindi texts for a paired elder", async () => {
    const { familyCookie, elderCookie } = await setupPairedElder(
      "Selvam Family",
      "Amma",
    );

    const exactTamil = "On Swiggy: மேலும் நிறைய உணவுகளை எப்படி add செய்வது?";
    expect(exactTamil.length).toBeLessThanOrEqual(80);
    const resExact = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        { kind: "teach", requestText: exactTamil },
        elderCookie,
      ),
    );
    expect([200, 201]).toContain(resExact.status);

    // 80-char Tamil and 80-char Hindi strings must also be accepted cleanly.
    const tamil80 = "தமிழ் ".repeat(14).trim().slice(0, 80);
    const hindi80 = "हिंदी ".repeat(14).trim().slice(0, 80);
    expect(tamil80.length).toBeLessThanOrEqual(80);
    expect(hindi80.length).toBeLessThanOrEqual(80);

    const resTa80 = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        { kind: "teach", requestText: tamil80 },
        elderCookie,
      ),
    );
    expect([200, 201]).toContain(resTa80.status);

    const resHi80 = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        { kind: "teach", requestText: hindi80 },
        elderCookie,
      ),
    );
    expect([200, 201]).toContain(resHi80.status);

    const list = await listAlerts(familyCookie);
    expect(list.some((a) => a.requestText === exactTamil)).toBe(true);
  });

  it("rejects safety matches, over-long text, and request_text on other kinds", async () => {
    const { familyCookie, elderCookie } = await setupPairedElder(
      "Rao Family",
      "Appa",
    );

    const scam = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        { kind: "teach", requestText: "someone is asking for my OTP" },
        elderCookie,
      ),
    );
    expect(scam.status).toBe(400);

    const tooLong = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        { kind: "teach", requestText: "a".repeat(81) },
        elderCookie,
      ),
    );
    expect(tooLong.status).toBe(400);

    for (const kind of ["help", "scam"]) {
      const res = await postAlert(
        makePost(
          `${ORIGIN}/api/alerts`,
          { kind, requestText: "book train ticket" },
          elderCookie,
        ),
      );
      expect(res.status).toBe(400);
    }

    expect(await listAlerts(familyCookie)).toHaveLength(0);
  });

  it("follows the 60-second duplicate rule per request text", async () => {
    const { familyCookie, elderCookie } = await setupPairedElder(
      "Iyer Family",
      "Paati",
    );
    const send = (text: string) =>
      postAlert(
        makePost(
          `${ORIGIN}/api/alerts`,
          { kind: "teach", requestText: text },
          elderCookie,
        ),
      );

    const first = await send("book train ticket");
    const again = await send("book train ticket");
    const other = await send("pay electricity bill");

    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(((await again.json()) as { id: string }).id).toBe(
      ((await first.json()) as { id: string }).id,
    );
    expect(other.status).toBe(201);
    expect(await listAlerts(familyCookie)).toHaveLength(2);
  });

  it("enforces ownership, elder sign-in, and the per-elder rate limit", async () => {
    const a = await setupPairedElder("Family A", "Amma");
    const b = await setupPairedElder("Family B", "Nani");

    // No elder cookie -> unauthorized
    const anon = await postAlert(
      makePost(`${ORIGIN}/api/alerts`, {
        kind: "teach",
        requestText: "book train ticket",
      }),
    );
    expect(anon.status).toBe(401);

    const res = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        { kind: "teach", requestText: "book train ticket" },
        a.elderCookie,
      ),
    );
    const { id } = (await res.json()) as { id: string };

    // Family B never sees or marks Family A's teach alert
    expect(await listAlerts(b.familyCookie)).toHaveLength(0);
    const foreignSeen = await postAlertSeen(
      makePost(`${ORIGIN}/api/alerts/${id}/seen`, {}, b.familyCookie),
      { params: Promise.resolve({ id }) },
    );
    expect(foreignSeen.status).toBe(404);

    // Rate limit: 6 alerts per minute per elder (the first one above counts)
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const r = await postAlert(
        makePost(
          `${ORIGIN}/api/alerts`,
          {
            kind: "teach",
            requestText: `learn task number ${"x".repeat(i + 1)}`,
          },
          a.elderCookie,
        ),
      );
      statuses.push(r.status);
    }
    expect(statuses.slice(0, 5).every((s) => s === 201)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it("'Draft steps with AI' is hidden server-side without keys, and the AI draft is always linted", async () => {
    const { familyCookie, elderId } = await setupPairedElder(
      "Menon Family",
      "Amma",
    );
    const body = {
      elderId,
      language: "ta",
      app: "IRCTC",
      task: "book train ticket",
      draftWithAI: true,
    };

    // No LLM keys -> not configured
    vi.stubEnv("LLM_API_KEY", "");
    vi.stubEnv("LLM_PROVIDER", "");
    const noKeys = await postCompile(
      makePost(`${ORIGIN}/api/guides/compile`, body, familyCookie),
    );
    expect(noKeys.status).toBe(503);

    // With keys: the (mocked) model drafts a risky step -> guideLint flags it.
    vi.stubEnv("LLM_API_KEY", "test-key");
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    const modelSteps = {
      steps: Array.from({ length: 8 }, (_, i) =>
        i === 1
          ? {
              text: "Unga OTP sollu apram Submit thodunga",
              target_words: ["Submit"],
            }
          : {
              text: `Step ${i + 1}: Next button thodunga`,
              target_words: ["Next"],
            },
      ),
    };
    const fetchMock = vi.fn(
      async (url: RequestInfo | URL, init?: RequestInit) => {
        expect(String(url)).toContain("api.anthropic.com");
        const sent = JSON.parse(String(init?.body)) as {
          messages: Array<{ content: string }>;
        };
        // Only app name, task title and language are sent.
        expect(JSON.parse(sent.messages[0].content)).toEqual({
          language: "ta",
          app: "IRCTC",
          task: "book train ticket",
        });
        return new Response(
          JSON.stringify({ content: [{ text: JSON.stringify(modelSteps) }] }),
          { status: 200 },
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const drafted = await postCompile(
      makePost(`${ORIGIN}/api/guides/compile`, body, familyCookie),
    );
    expect(drafted.status).toBe(200);
    const data = (await drafted.json()) as {
      aiDraft: boolean;
      draft: { steps: Array<{ target_words: string[] }> };
      safety: { ok: boolean; problems: Array<{ stepIndex: number }> };
    };
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(data.aiDraft).toBe(true);
    expect(data.draft.steps).toHaveLength(6); // capped at 6 steps
    expect(data.draft.steps[1].target_words).toEqual(["Submit"]);
    expect(data.safety.ok).toBe(false);
    expect(data.safety.problems.some((p) => p.stepIndex === 1)).toBe(true);
  });
});
