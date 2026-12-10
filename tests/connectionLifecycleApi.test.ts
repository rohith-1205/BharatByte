// @vitest-environment node
/**
 * Server lifecycle tests for family-elder connection states (PGlite + real route handlers):
 * - pair -> Connected with pairedAt and lastSeenAt set
 * - lastSeenAt updated at most once every 5 minutes across /api/elder/me, /api/elder/guides, POST /api/alerts
 * - max 5 elders per family
 * - reconnect issues a new code on the SAME elder row, keeps guides + phone, old cookie stays 401
 * - elder self-disconnect (POST /api/elder/unpair) sets revoked_at, clears cookie, shows Disconnected to family
 * - remove elder cascades guides, alerts, and pairing codes
 * - another family always receives 404 on every elder action
 */
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postAlerts } from "@/app/api/alerts/route";
import { GET as getElderGuides } from "@/app/api/elder/guides/route";
import { GET as getElderMe } from "@/app/api/elder/me/route";
import { POST as postElderUnpair } from "@/app/api/elder/unpair/route";
import {
  DELETE as deleteElder,
  PATCH as patchElder,
} from "@/app/api/family/elders/[id]/route";
import { POST as revokeElder } from "@/app/api/family/elders/[id]/revoke/route";
import { POST as postElder } from "@/app/api/family/elders/route";
import { GET as getFamilyGuides } from "@/app/api/family/guides/route";
import { GET as getFamilyRoute, POST as postFamily } from "@/app/api/family/route";
import { POST as postGuide } from "@/app/api/guides/route";
import { POST as postPairClaim } from "@/app/api/pair/claim/route";
import { POST as postPair } from "@/app/api/pair/route";
import { setTestDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { compileGuideFromRules } from "@/lib/guides/compileRules";
import { clearRateLimits } from "@/lib/security/rateLimit";

const ORIGIN = "http://localhost:3000";

function extractCookie(setCookieHeader: string | null, name: string): string {
  const match = setCookieHeader?.match(new RegExp(`${name}=([^;]+)`));
  expect(match?.[1]).toBeTruthy();
  return decodeURIComponent(match![1]);
}

function makeReq(
  urlPath: string,
  options: {
    method?: string;
    cookie?: string;
    origin?: string | null;
    body?: unknown;
  } = {}
): Request {
  const headers = new Headers();
  if (options.origin !== null) {
    headers.set("origin", options.origin ?? ORIGIN);
  }
  if (options.cookie) {
    headers.set("cookie", options.cookie);
  }
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return new Request(`${ORIGIN}${urlPath}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

describe("Connection lifecycle API & security", () => {
  let pglite: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    clearRateLimits();
    pglite = new PGlite();
    db = drizzle(pglite, { schema });
    await migrate(db, {
      migrationsFolder: path.resolve(process.cwd(), "drizzle"),
    });
    setTestDb(db as unknown as Parameters<typeof setTestDb>[0]);
  });

  afterEach(async () => {
    vi.useRealTimers();
    setTestDb(null);
    await pglite.close();
  });

  async function createFamilyAndElder(familyName = "Rajan Family", elderName = "Amma") {
    const famRes = await postFamily(
      makeReq("/api/family", { method: "POST", body: { name: familyName } })
    );
    expect(famRes.status).toBe(201);
    const familyCookie = `bb_family=${extractCookie(
      famRes.headers.get("set-cookie"),
      "bb_family"
    )}`;

    const elderRes = await postElder(
      makeReq("/api/family/elders", {
        method: "POST",
        cookie: familyCookie,
        body: { displayName: elderName, language: "ta" },
      })
    );
    expect(elderRes.status).toBe(201);
    const elder = (await elderRes.json()) as { id: string; status: string };
    return { familyCookie, elder };
  }

  async function pairElder(familyCookie: string, elderId: string) {
    const pairRes = await postPair(
      makeReq("/api/pair", {
        method: "POST",
        cookie: familyCookie,
        body: { elderId },
      })
    );
    expect(pairRes.status).toBe(201);
    const { wordCode } = (await pairRes.json()) as { wordCode: string };

    const claimRes = await postPairClaim(
      makeReq("/api/pair/claim", {
        method: "POST",
        body: { wordCode },
      })
    );
    expect(claimRes.status).toBe(200);
    const elderCookie = `bb_elder=${extractCookie(
      claimRes.headers.get("set-cookie"),
      "bb_elder"
    )}`;
    return { wordCode, elderCookie };
  }

  it("sets pairedAt + lastSeenAt on claim and throttles lastSeenAt updates to once per 5 minutes", async () => {
    vi.useFakeTimers();
    const t0 = new Date("2026-12-01T10:00:00.000Z");
    vi.setSystemTime(t0);

    const { familyCookie, elder } = await createFamilyAndElder();
    expect(elder.status).toBe("not_paired");

    const { elderCookie } = await pairElder(familyCookie, elder.id);

    const dash1 = await getFamilyRoute(
      makeReq("/api/family", { cookie: familyCookie })
    );
    expect(dash1.status).toBe(200);
    const d1 = (await dash1.json()) as {
      elders: Array<{ status: string; pairedAt: string | null; lastSeenAt: string | null }>;
    };
    expect(d1.elders[0]?.status).toBe("paired");
    expect(d1.elders[0]?.pairedAt).toBe(t0.toISOString());
    expect(d1.elders[0]?.lastSeenAt).toBe(t0.toISOString());

    // Advance 2 minutes (< 5 min throttle) and hit /api/elder/me, /api/elder/guides, POST /api/alerts
    vi.setSystemTime(new Date(t0.getTime() + 2 * 60_000));
    expect((await getElderMe(makeReq("/api/elder/me", { cookie: elderCookie }))).status).toBe(200);
    expect(
      (await getElderGuides(makeReq("/api/elder/guides", { cookie: elderCookie }))).status
    ).toBe(200);
    expect(
      (
        await postAlerts(
          makeReq("/api/alerts", {
            method: "POST",
            cookie: elderCookie,
            body: { kind: "help" },
          })
        )
      ).status
    ).toBe(201);

    const [rowAfter2m] = await db
      .select()
      .from(schema.elders)
      .where(eq(schema.elders.id, elder.id));
    expect(rowAfter2m.lastSeenAt?.toISOString()).toBe(t0.toISOString());

    // Advance past 5 minutes -> /api/alerts updates lastSeenAt
    const t6 = new Date(t0.getTime() + 6 * 60_000);
    vi.setSystemTime(t6);
    expect(
      (
        await postAlerts(
          makeReq("/api/alerts", {
            method: "POST",
            cookie: elderCookie,
            body: { kind: "scam", reason: "otp_pin" },
          })
        )
      ).status
    ).toBe(201);

    const [rowAfter6m] = await db
      .select()
      .from(schema.elders)
      .where(eq(schema.elders.id, elder.id));
    expect(rowAfter6m.lastSeenAt?.toISOString()).toBe(t6.toISOString());
  });

  it("enforces max 5 elders per family", async () => {
    const { familyCookie } = await createFamilyAndElder("Big Family", "Parent 1");
    for (let i = 2; i <= 5; i++) {
      const res = await postElder(
        makeReq("/api/family/elders", {
          method: "POST",
          cookie: familyCookie,
          body: { displayName: `Parent ${i}`, language: "en" },
        })
      );
      expect(res.status).toBe(201);
    }

    const sixth = await postElder(
      makeReq("/api/family/elders", {
        method: "POST",
        cookie: familyCookie,
        body: { displayName: "Parent 6", language: "en" },
      })
    );
    expect(sixth.status).toBe(400);
    const body = (await sixth.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("bad_request");
    expect(body.error.message).toMatch(/5/);
  });

  it("reconnect keeps the same elder row, taught guides, and phone number while old cookie stays 401 forever", async () => {
    const { familyCookie, elder } = await createFamilyAndElder();
    const { elderCookie: oldCookie } = await pairElder(familyCookie, elder.id);

    // Save elder phone + a taught guide before disconnecting
    const phoneRes = await patchElder(
      makeReq(`/api/family/elders/${elder.id}`, {
        method: "PATCH",
        cookie: familyCookie,
        body: { phone: "9876543210", phoneConsent: true },
      }),
      { params: Promise.resolve({ id: elder.id }) }
    );
    expect(phoneRes.status).toBe(200);

    const draft = compileGuideFromRules({
      elderId: elder.id,
      language: "ta",
      app: "YouTube",
      task: "பாடல் தேட",
      steps: ["மேலே Search-ஐத் தட்டவும்"],
    });
    const saveGuideRes = await postGuide(
      makeReq("/api/guides", {
        method: "POST",
        cookie: familyCookie,
        body: { elderId: elder.id, guide: draft },
      })
    );
    expect(saveGuideRes.status).toBe(201);

    // Disconnect (revoke)
    const revokeRes = await revokeElder(
      makeReq(`/api/family/elders/${elder.id}/revoke`, {
        method: "POST",
        cookie: familyCookie,
        body: {},
      }),
      { params: Promise.resolve({ id: elder.id }) }
    );
    expect(revokeRes.status).toBe(200);

    // Reconnect on SAME elderId
    const { elderCookie: newCookie } = await pairElder(familyCookie, elder.id);

    // Old device cookie MUST remain 401 forever
    expect((await getElderMe(makeReq("/api/elder/me", { cookie: oldCookie }))).status).toBe(401);
    expect(
      (await getElderGuides(makeReq("/api/elder/guides", { cookie: oldCookie }))).status
    ).toBe(401);

    // New device cookie gets the kept guide + family dashboard still has phone
    const newGuidesRes = await getElderGuides(
      makeReq("/api/elder/guides", { cookie: newCookie })
    );
    expect(newGuidesRes.status).toBe(200);
    const guides = (await newGuidesRes.json()) as Array<{ guide_id: string }>;
    expect(guides).toHaveLength(1);
    expect(guides[0].guide_id).toBe(draft.guide_id);

    const dash = await getFamilyRoute(makeReq("/api/family", { cookie: familyCookie }));
    const dashData = (await dash.json()) as {
      elders: Array<{ id: string; status: string; phone: string | null }>;
    };
    expect(dashData.elders[0].id).toBe(elder.id);
    expect(dashData.elders[0].status).toBe("paired");
    expect(dashData.elders[0].phone).toBe("+919876543210");
  });

  it("elder self-disconnect (POST /api/elder/unpair) revokes session, clears cookie, rejects cross-origin, and sets Disconnected", async () => {
    const { familyCookie, elder } = await createFamilyAndElder();
    const { elderCookie } = await pairElder(familyCookie, elder.id);

    // Cross-origin blocked
    const crossOrigin = await postElderUnpair(
      makeReq("/api/elder/unpair", {
        method: "POST",
        cookie: elderCookie,
        origin: "https://evil.example",
      })
    );
    expect(crossOrigin.status).toBe(403);

    // Unauthenticated blocked
    const noAuth = await postElderUnpair(
      makeReq("/api/elder/unpair", { method: "POST" })
    );
    expect(noAuth.status).toBe(401);

    // Valid unpair -> 204 + clear cookie + no-store
    const res = await postElderUnpair(
      makeReq("/api/elder/unpair", { method: "POST", cookie: elderCookie })
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const cleared = res.headers.get("set-cookie") ?? "";
    expect(cleared).toContain("bb_elder=");
    expect(cleared).toContain("Max-Age=0");
    expect(cleared.toLowerCase()).toContain("httponly");

    // Cookie is immediately invalid
    expect((await getElderMe(makeReq("/api/elder/me", { cookie: elderCookie }))).status).toBe(401);

    // Family sees Disconnected (status === "revoked")
    const dash = await getFamilyRoute(makeReq("/api/family", { cookie: familyCookie }));
    const dashData = (await dash.json()) as { elders: Array<{ status: string }> };
    expect(dashData.elders[0].status).toBe("revoked");
  });

  it("claim distinguishes already_used vs expired vs wrong code", async () => {
    const { familyCookie, elder } = await createFamilyAndElder();
    const { wordCode } = await pairElder(familyCookie, elder.id);

    // Second claim of same code -> already_used (410)
    const reuseRes = await postPairClaim(
      makeReq("/api/pair/claim", {
        method: "POST",
        body: { wordCode },
      })
    );
    expect(reuseRes.status).toBe(410);
    const reuseBody = (await reuseRes.json()) as { error: { code: string } };
    expect(reuseBody.error.code).toBe("already_used");

    // Create a second code and force its expiry in DB -> expired (410)
    const p2Res = await postPair(
      makeReq("/api/pair", {
        method: "POST",
        cookie: familyCookie,
        body: { elderId: elder.id },
      })
    );
    expect(p2Res.status).toBe(201);
    const p2 = (await p2Res.json()) as { wordCode: string };
    await db
      .update(schema.pairingCodes)
      .set({ expiresAt: new Date(Date.now() - 10_000) })
      .where(eq(schema.pairingCodes.elderId, elder.id));

    const expRes = await postPairClaim(
      makeReq("/api/pair/claim", {
        method: "POST",
        body: { wordCode: p2.wordCode },
      })
    );
    expect(expRes.status).toBe(410);
    const expBody = (await expRes.json()) as { error: { code: string } };
    expect(expBody.error.code).toBe("expired");

    // Wrong words -> 400 bad_request
    const badRes = await postPairClaim(
      makeReq("/api/pair/claim", {
        method: "POST",
        body: { wordCode: "totally wrong words" },
      })
    );
    expect(badRes.status).toBe(400);
    const badBody = (await badRes.json()) as { error: { code: string } };
    expect(badBody.error.code).toBe("bad_request");
  });

  it("remove elder cascades guides, alerts, and pairing codes, and another family gets 404 on every action", async () => {
    const { familyCookie, elder } = await createFamilyAndElder("Family A", "Amma");
    const { elderCookie } = await pairElder(familyCookie, elder.id);

    // Create guide + alert + un-consumed pairing code
    const draft = compileGuideFromRules({
      elderId: elder.id,
      language: "ta",
      app: "YouTube",
      task: "பாடல் தேட",
      steps: ["Search-ஐத் தட்டவும்"],
    });
    expect(
      (
        await postGuide(
          makeReq("/api/guides", {
            method: "POST",
            cookie: familyCookie,
            body: { elderId: elder.id, guide: draft },
          })
        )
      ).status
    ).toBe(201);
    expect(
      (
        await postAlerts(
          makeReq("/api/alerts", {
            method: "POST",
            cookie: elderCookie,
            body: { kind: "help" },
          })
        )
      ).status
    ).toBe(201);

    // Family B gets 404 on every elder action
    const { familyCookie: familyBCookie } = await createFamilyAndElder("Family B", "Appa");
    expect(
      (
        await postPair(
          makeReq("/api/pair", {
            method: "POST",
            cookie: familyBCookie,
            body: { elderId: elder.id },
          })
        )
      ).status
    ).toBe(404);
    expect(
      (
        await revokeElder(
          makeReq(`/api/family/elders/${elder.id}/revoke`, {
            method: "POST",
            cookie: familyBCookie,
            body: {},
          }),
          { params: Promise.resolve({ id: elder.id }) }
        )
      ).status
    ).toBe(404);
    expect(
      (
        await patchElder(
          makeReq(`/api/family/elders/${elder.id}`, {
            method: "PATCH",
            cookie: familyBCookie,
            body: { phone: "9876543210", phoneConsent: true },
          }),
          { params: Promise.resolve({ id: elder.id }) }
        )
      ).status
    ).toBe(404);
    expect(
      (
        await deleteElder(
          makeReq(`/api/family/elders/${elder.id}`, {
            method: "DELETE",
            cookie: familyBCookie,
            body: {},
          }),
          { params: Promise.resolve({ id: elder.id }) }
        )
      ).status
    ).toBe(404);
    expect(
      (
        await getFamilyGuides(
          makeReq(`/api/family/guides?elderId=${elder.id}`, {
            cookie: familyBCookie,
          })
        )
      ).status
    ).toBe(404);

    // Family A deletes elder -> guides, alerts, and pairing codes all removed
    const delRes = await deleteElder(
      makeReq(`/api/family/elders/${elder.id}`, {
        method: "DELETE",
        cookie: familyCookie,
        body: {},
      }),
      { params: Promise.resolve({ id: elder.id }) }
    );
    expect(delRes.status).toBe(200);

    expect(
      await db.select().from(schema.elders).where(eq(schema.elders.id, elder.id))
    ).toHaveLength(0);
    expect(
      await db.select().from(schema.familyGuides).where(eq(schema.familyGuides.elderId, elder.id))
    ).toHaveLength(0);
    expect(
      await db.select().from(schema.alerts).where(eq(schema.alerts.elderId, elder.id))
    ).toHaveLength(0);
    expect(
      await db.select().from(schema.pairingCodes).where(eq(schema.pairingCodes.elderId, elder.id))
    ).toHaveLength(0);
  });
});
