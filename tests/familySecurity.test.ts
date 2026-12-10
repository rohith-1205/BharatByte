// @vitest-environment node
/**
 * Comprehensive unit and integration tests for family/elder security helpers,
 * Drizzle Postgres migrations (via in-memory PGlite), origin/JSON guards,
 * pairing codes, rate limits, ownership, revocation, deletion, and 503 unconfigured fallback.
 */
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getElderMe } from "@/app/api/elder/me/route";
import { DELETE as deleteElder } from "@/app/api/family/elders/[id]/route";
import { POST as revokeElder } from "@/app/api/family/elders/[id]/revoke/route";
import { POST as postElder } from "@/app/api/family/elders/route";
import { GET as getFamilyRoute, POST as postFamily } from "@/app/api/family/route";
import { GET as getHealth } from "@/app/api/health/route";
import { POST as postPairClaim } from "@/app/api/pair/claim/route";
import { POST as postPair } from "@/app/api/pair/route";
import { setTestDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { pairingCodes } from "@/lib/db/schema";
import { requireSameOrigin } from "@/lib/security/guard";
import { hashKey, newKey, safeEqual } from "@/lib/security/keys";
import { clearRateLimits } from "@/lib/security/rateLimit";
import { newWordCode, WORDS } from "@/lib/security/wordlist";

const ORIGIN = "http://localhost:3000";

function extractCookie(setCookieHeader: string | null, name: string): string {
  expect(setCookieHeader).toBeTruthy();
  const match = setCookieHeader?.match(new RegExp(`${name}=([^;]+)`));
  expect(match?.[1]).toBeTruthy();
  return decodeURIComponent(match![1]);
}

function assertSecurityHeaders(
  response: Response,
  expectedCookieName?: string
) {
  expect(response.headers.get("cache-control")).toBe("no-store");
  if (expectedCookieName) {
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${expectedCookieName}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");
    expect(setCookie.toLowerCase()).toContain("secure");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");
  }
}

describe("Family & pairing security helpers + API endpoints", () => {
  let pglite: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

  beforeEach(async () => {
    delete process.env.DATABASE_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    clearRateLimits();

    pglite = new PGlite();
    db = drizzle(pglite, { schema });
    await migrate(db, {
      migrationsFolder: path.join(process.cwd(), "drizzle"),
    });
    setTestDb(db);
  });

  afterEach(async () => {
    vi.useRealTimers();
    setTestDb(null);
    await pglite.close();
    clearRateLimits();

    if (originalDatabaseUrl !== undefined) {
      process.env.DATABASE_URL = originalDatabaseUrl;
    } else {
      delete process.env.DATABASE_URL;
    }
    if (originalAppUrl !== undefined) {
      process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
    } else {
      delete process.env.NEXT_PUBLIC_APP_URL;
    }
  });

  it("keys: generates distinct random keys, stable hashes, and constant-time comparisons", () => {
    const k1 = newKey();
    const k2 = newKey();
    expect(k1).not.toBe(k2);
    expect(k1.length).toBeGreaterThanOrEqual(40);

    expect(hashKey(k1)).toBe(hashKey(k1));
    expect(hashKey(k1)).not.toBe(hashKey(k2));

    expect(safeEqual("abc123", "abc123")).toBe(true);
    expect(safeEqual("abc123", "abc124")).toBe(false);
    expect(safeEqual("short", "much-longer")).toBe(false);
  });

  it("wordlist: holds >= 1000 unique lowercase 3-7 letter words and generates valid word codes", () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(1000);
    expect(new Set(WORDS).size).toBe(WORDS.length);
    for (const word of WORDS) {
      expect(word).toMatch(/^[a-z]{3,7}$/);
    }

    for (let i = 0; i < 20; i += 1) {
      expect(newWordCode()).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);
    }
  });

  it("origin guard blocks missing/foreign origins, allows same-origin and proxy headers", () => {
    const foreign = requireSameOrigin(
      new Request(`${ORIGIN}/api/family`, {
        method: "POST",
        headers: { Origin: "https://evil.example" },
      })
    );
    expect(foreign?.status).toBe(403);

    const missing = requireSameOrigin(
      new Request(`${ORIGIN}/api/family`, { method: "POST" })
    );
    expect(missing?.status).toBe(403);

    const same = requireSameOrigin(
      new Request(`${ORIGIN}/api/family`, {
        method: "POST",
        headers: { Origin: ORIGIN },
      })
    );
    expect(same).toBeNull();

    const forwarded = requireSameOrigin(
      new Request("http://127.0.0.1:3000/api/family", {
        method: "POST",
        headers: {
          "x-forwarded-proto": "https",
          "x-forwarded-host": "bharatbyte.vercel.app",
          Origin: "https://bharatbyte.vercel.app",
        },
      })
    );
    expect(forwarded).toBeNull();
  });

  it("runs full pairing lifecycle, enforces expiry, one-time use, replacement, wrong code, and IP rate limit", async () => {
    // Health reports db: ok with live PGlite
    const healthRes = await getHealth();
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ ok: true, db: "ok" });
    assertSecurityHeaders(healthRes);

    // 1. Create family A
    const famRes = await postFamily(
      new Request(`${ORIGIN}/api/family`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Sivakumar Family" }),
      })
    );
    expect(famRes.status).toBe(201);
    assertSecurityHeaders(famRes, "bb_family");
    const familyCookie = extractCookie(
      famRes.headers.get("set-cookie"),
      "bb_family"
    );
    const famBody = (await famRes.json()) as { id: string; name: string };
    expect(famBody.name).toBe("Sivakumar Family");
    expect(JSON.stringify(famBody)).not.toContain(familyCookie);

    // Re-calling POST /api/family with existing cookie returns existing family (200)
    const famReuseRes = await postFamily(
      new Request(`${ORIGIN}/api/family`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${familyCookie}`,
        },
        body: JSON.stringify({ name: "Ignored Name" }),
      })
    );
    expect(famReuseRes.status).toBe(200);
    expect((await famReuseRes.json()).id).toBe(famBody.id);

    // 2. Create elder
    const elderRes = await postElder(
      new Request(`${ORIGIN}/api/family/elders`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${familyCookie}`,
        },
        body: JSON.stringify({ displayName: "Amma", language: "ta" }),
      })
    );
    expect(elderRes.status).toBe(201);
    assertSecurityHeaders(elderRes);
    const elderBody = (await elderRes.json()) as {
      id: string;
      displayName: string;
      language: string;
      status: string;
    };
    expect(elderBody.status).toBe("not_paired");

    // 3. Create first pairing code, then replace with second pairing code
    const pair1Res = await postPair(
      new Request(`${ORIGIN}/api/pair`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${familyCookie}`,
        },
        body: JSON.stringify({ elderId: elderBody.id }),
      })
    );
    expect(pair1Res.status).toBe(201);
    assertSecurityHeaders(pair1Res);
    const pair1 = (await pair1Res.json()) as {
      wordCode: string;
      qrPayload: string;
      expiresAt: string;
    };
    expect(pair1.wordCode).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);
    expect(pair1.qrPayload).toBe(`${ORIGIN}/connect?code=${pair1.wordCode}`);

    const pair2Res = await postPair(
      new Request(`${ORIGIN}/api/pair`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${familyCookie}`,
        },
        body: JSON.stringify({ elderId: elderBody.id }),
      })
    );
    expect(pair2Res.status).toBe(201);
    const pair2 = (await pair2Res.json()) as { wordCode: string };

    // Old replaced code returns 400 bad_request
    const oldClaimRes = await postPairClaim(
      new Request(`${ORIGIN}/api/pair/claim`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          "x-forwarded-for": "10.0.0.1",
        },
        body: JSON.stringify({ wordCode: pair1.wordCode }),
      })
    );
    expect(oldClaimRes.status).toBe(400);
    assertSecurityHeaders(oldClaimRes);

    // Wrong code returns 400
    const badClaimRes = await postPairClaim(
      new Request(`${ORIGIN}/api/pair/claim`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          "x-forwarded-for": "10.0.0.1",
        },
        body: JSON.stringify({ wordCode: "wrong-code-here" }),
      })
    );
    expect(badClaimRes.status).toBe(400);

    // Claiming active code with spaces/uppercase normalizes cleanly & sets bb_elder
    const spacedCode = `  ${pair2.wordCode.replace(/-/g, " ").toUpperCase()}  `;
    const claimRes = await postPairClaim(
      new Request(`${ORIGIN}/api/pair/claim`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          "x-forwarded-for": "10.0.0.1",
        },
        body: JSON.stringify({ wordCode: spacedCode }),
      })
    );
    expect(claimRes.status).toBe(200);
    assertSecurityHeaders(claimRes, "bb_elder");
    const elderCookie = extractCookie(
      claimRes.headers.get("set-cookie"),
      "bb_elder"
    );
    const claimBody = await claimRes.json();
    expect(claimBody).toEqual({ elderName: "Amma", language: "ta" });
    expect(JSON.stringify(claimBody)).not.toContain(elderCookie);

    // Claiming the same code again returns 410 expired
    const replayClaimRes = await postPairClaim(
      new Request(`${ORIGIN}/api/pair/claim`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          "x-forwarded-for": "10.0.0.1",
        },
        body: JSON.stringify({ wordCode: pair2.wordCode }),
      })
    );
    expect(replayClaimRes.status).toBe(410);

    // Verify GET /api/elder/me succeeds and contains no raw secret
    const meRes = await getElderMe(
      new Request(`${ORIGIN}/api/elder/me`, {
        headers: { Cookie: `bb_elder=${elderCookie}` },
      })
    );
    expect(meRes.status).toBe(200);
    assertSecurityHeaders(meRes);
    expect(await meRes.json()).toEqual({
      elderName: "Amma",
      language: "ta",
      familyName: "Sivakumar Family",
      pairedAt: expect.any(String),
      contacts: [],
    });

    // Expiry check after 10 minutes using fake timers
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
    const pair3Res = await postPair(
      new Request(`${ORIGIN}/api/pair`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${familyCookie}`,
        },
        body: JSON.stringify({ elderId: elderBody.id }),
      })
    );
    const pair3 = (await pair3Res.json()) as { wordCode: string };

    vi.advanceTimersByTime(10 * 60 * 1000 + 1000);
    const expiredRes = await postPairClaim(
      new Request(`${ORIGIN}/api/pair/claim`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          "x-forwarded-for": "10.0.0.9",
        },
        body: JSON.stringify({ wordCode: pair3.wordCode }),
      })
    );
    expect(expiredRes.status).toBe(410);
    vi.useRealTimers();

    // IP rate limit: 11th claim in a minute returns 429 rate_limited
    for (let i = 0; i < 10; i += 1) {
      const okCount = await postPairClaim(
        new Request(`${ORIGIN}/api/pair/claim`, {
          method: "POST",
          headers: {
            Origin: ORIGIN,
            "Content-Type": "application/json",
            "x-forwarded-for": "203.0.113.5",
          },
          body: JSON.stringify({ wordCode: "one-two-three" }),
        })
      );
      expect(okCount.status).toBe(400);
    }

    const rateLimitedRes = await postPairClaim(
      new Request(`${ORIGIN}/api/pair/claim`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          "x-forwarded-for": "203.0.113.5",
        },
        body: JSON.stringify({ wordCode: "one-two-three" }),
      })
    );
    expect(rateLimitedRes.status).toBe(429);
    expect((await rateLimitedRes.json()).error.code).toBe("rate_limited");
  });

  it("enforces family ownership, revokes old elder devices, and cascades deletions", async () => {
    // Create Family A + Elder A
    const famARes = await postFamily(
      new Request(`${ORIGIN}/api/family`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Family A" }),
      })
    );
    const cookieA = extractCookie(
      famARes.headers.get("set-cookie"),
      "bb_family"
    );

    // Create Family B + Elder B
    const famBRes = await postFamily(
      new Request(`${ORIGIN}/api/family`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Family B" }),
      })
    );
    const cookieB = extractCookie(
      famBRes.headers.get("set-cookie"),
      "bb_family"
    );

    const elderBRes = await postElder(
      new Request(`${ORIGIN}/api/family/elders`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${cookieB}`,
        },
        body: JSON.stringify({ displayName: "Appa", language: "en" }),
      })
    );
    const elderB = (await elderBRes.json()) as { id: string };

    // Family A cannot pair, revoke, or delete Family B's elder (404)
    const crossPair = await postPair(
      new Request(`${ORIGIN}/api/pair`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${cookieA}`,
        },
        body: JSON.stringify({ elderId: elderB.id }),
      })
    );
    expect(crossPair.status).toBe(404);

    const crossRevoke = await revokeElder(
      new Request(`${ORIGIN}/api/family/elders/${elderB.id}/revoke`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${cookieA}`,
        },
      }),
      { params: Promise.resolve({ id: elderB.id }) }
    );
    expect(crossRevoke.status).toBe(404);

    const crossDelete = await deleteElder(
      new Request(`${ORIGIN}/api/family/elders/${elderB.id}`, {
        method: "DELETE",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${cookieA}`,
        },
      }),
      { params: Promise.resolve({ id: elderB.id }) }
    );
    expect(crossDelete.status).toBe(404);

    // Pair Elder B cleanly
    const pairB = await postPair(
      new Request(`${ORIGIN}/api/pair`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${cookieB}`,
        },
        body: JSON.stringify({ elderId: elderB.id }),
      })
    );
    const { wordCode } = (await pairB.json()) as { wordCode: string };
    const claimB = await postPairClaim(
      new Request(`${ORIGIN}/api/pair/claim`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ wordCode }),
      })
    );
    const elderCookie = extractCookie(
      claimB.headers.get("set-cookie"),
      "bb_elder"
    );

    // Revoke Elder B -> old cookie now gets 401
    const revokeRes = await revokeElder(
      new Request(`${ORIGIN}/api/family/elders/${elderB.id}/revoke`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${cookieB}`,
        },
      }),
      { params: Promise.resolve({ id: elderB.id }) }
    );
    expect(revokeRes.status).toBe(200);
    assertSecurityHeaders(revokeRes);

    const meAfterRevoke = await getElderMe(
      new Request(`${ORIGIN}/api/elder/me`, {
        headers: { Cookie: `bb_elder=${elderCookie}` },
      })
    );
    expect(meAfterRevoke.status).toBe(401);

    // Generate another code, then delete Elder B -> removes elder & cascades pairing codes
    await postPair(
      new Request(`${ORIGIN}/api/pair`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${cookieB}`,
        },
        body: JSON.stringify({ elderId: elderB.id }),
      })
    );
    const deleteRes = await deleteElder(
      new Request(`${ORIGIN}/api/family/elders/${elderB.id}`, {
        method: "DELETE",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${cookieB}`,
        },
      }),
      { params: Promise.resolve({ id: elderB.id }) }
    );
    expect(deleteRes.status).toBe(200);
    assertSecurityHeaders(deleteRes);

    const remainingCodes = await db
      .select()
      .from(pairingCodes)
      .where(eq(pairingCodes.elderId, elderB.id));
    expect(remainingCodes).toHaveLength(0);

    const famListRes = await getFamilyRoute(
      new Request(`${ORIGIN}/api/family`, {
        headers: { Cookie: `bb_family=${cookieB}` },
      })
    );
    expect((await famListRes.json()).elders).toEqual([]);
  });

  it("returns 503 not_configured across every family and pairing endpoint when no database is configured", async () => {
    setTestDb(null);
    delete process.env.DATABASE_URL;

    const checks = [
      await getFamilyRoute(new Request(`${ORIGIN}/api/family`)),
      await postFamily(
        new Request(`${ORIGIN}/api/family`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Test" }),
        })
      ),
      await postElder(
        new Request(`${ORIGIN}/api/family/elders`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ displayName: "Amma", language: "en" }),
        })
      ),
      await postPair(
        new Request(`${ORIGIN}/api/pair`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({
            elderId: "00000000-0000-0000-0000-000000000000",
          }),
        })
      ),
      await postPairClaim(
        new Request(`${ORIGIN}/api/pair/claim`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ wordCode: "river-mango-lamp" }),
        })
      ),
      await getElderMe(new Request(`${ORIGIN}/api/elder/me`)),
      await revokeElder(
        new Request(
          `${ORIGIN}/api/family/elders/00000000-0000-0000-0000-000000000000/revoke`,
          {
            method: "POST",
            headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          }
        ),
        {
          params: Promise.resolve({
            id: "00000000-0000-0000-0000-000000000000",
          }),
        }
      ),
      await deleteElder(
        new Request(
          `${ORIGIN}/api/family/elders/00000000-0000-0000-0000-000000000000`,
          {
            method: "DELETE",
            headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          }
        ),
        {
          params: Promise.resolve({
            id: "00000000-0000-0000-0000-000000000000",
          }),
        }
      ),
    ];

    for (const res of checks) {
      expect(res.status).toBe(503);
      assertSecurityHeaders(res);
      expect(await res.json()).toEqual({
        error: {
          code: "not_configured",
          message: "Family features need a database.",
        },
      });
    }
  });
});
