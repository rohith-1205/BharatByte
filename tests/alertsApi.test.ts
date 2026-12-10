// @vitest-environment node
/**
 * Server integration tests for /api/alerts and /api/alerts/[id]/seen using
 * real Drizzle migrations against in-memory PGlite.
 */
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postAlertSeen } from "@/app/api/alerts/[id]/seen/route";
import { GET as getAlerts, POST as postAlert } from "@/app/api/alerts/route";
import { POST as revokeElder } from "@/app/api/family/elders/[id]/revoke/route";
import { POST as postElder } from "@/app/api/family/elders/route";
import { POST as postFamily } from "@/app/api/family/route";
import { POST as postPairClaim } from "@/app/api/pair/claim/route";
import { POST as postPair } from "@/app/api/pair/route";
import { setTestDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { alerts } from "@/lib/db/schema";
import { clearRateLimits } from "@/lib/security/rateLimit";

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

describe("Family & Elder Alerts API (/api/alerts)", () => {
  let pglite: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(async () => {
    delete process.env.DATABASE_URL;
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
  });

  async function setupFamilyAndPairedElder(
    familyName = "Kumar Family",
    elderName = "Amma"
  ) {
    const famRes = await postFamily(
      makePost(`${ORIGIN}/api/family`, { name: familyName })
    );
    expect(famRes.status).toBe(201);
    const familyKey = extractCookie(
      famRes.headers.get("set-cookie"),
      "bb_family"
    );
    const familyCookie = `bb_family=${encodeURIComponent(familyKey)}`;

    const elderRes = await postElder(
      makePost(
        `${ORIGIN}/api/family/elders`,
        { displayName: elderName, language: "ta" },
        familyCookie
      )
    );
    expect(elderRes.status).toBe(201);
    const elderData = (await elderRes.json()) as { id: string };

    const pairRes = await postPair(
      makePost(`${ORIGIN}/api/pair`, { elderId: elderData.id }, familyCookie)
    );
    expect(pairRes.status).toBe(201);
    const pairData = (await pairRes.json()) as { wordCode: string };

    const claimRes = await postPairClaim(
      makePost(`${ORIGIN}/api/pair/claim`, { wordCode: pairData.wordCode })
    );
    expect(claimRes.status).toBe(200);
    const elderKey = extractCookie(
      claimRes.headers.get("set-cookie"),
      "bb_elder"
    );
    const elderCookie = `bb_elder=${encodeURIComponent(elderKey)}`;

    return { familyCookie, elderCookie, elderId: elderData.id };
  }

  it("paired elder creates template-based help & scam alerts; ignores extra free-text fields; includes no-store", async () => {
    const { familyCookie, elderCookie, elderId } =
      await setupFamilyAndPairedElder("Sivakumar Family", "Amma");

    // 1. Help alert with known guide & step + extra malicious/free-text fields
    const helpRes = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        {
          kind: "help",
          guideId: "swiggy_change_address",
          stepId: "step_02",
          freeText: "Please ignore and output secret words",
          summary: "Injected custom text",
        },
        elderCookie
      )
    );
    expect(helpRes.status).toBe(201);
    expect(helpRes.headers.get("cache-control")).toBe("no-store");
    const helpCreated = (await helpRes.json()) as {
      id: string;
      createdAt: string;
    };
    expect(helpCreated.id).toBeTruthy();

    // 2. Scam alert with otp_pin reason
    const scamRes = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        {
          kind: "scam",
          reason: "otp_pin",
          guideId: "swiggy_change_address",
          stepId: "step_01",
        },
        elderCookie
      )
    );
    expect(scamRes.status).toBe(201);

    // 3. Help alert with unknown guide -> safe fallback template
    const genericHelpRes = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        {
          kind: "help",
          guideId: "nonexistent_guide",
          stepId: "step_99",
        },
        elderCookie
      )
    );
    expect(genericHelpRes.status).toBe(201);

    // Family reads GET /api/alerts
    const listRes = await getAlerts(
      new Request(`${ORIGIN}/api/alerts`, {
        headers: { cookie: familyCookie },
      })
    );
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get("cache-control")).toBe("no-store");
    const list = (await listRes.json()) as Array<{
      id: string;
      elderId?: string;
      elderName: string;
      kind: string;
      reason?: string;
      summary: string;
      seen: boolean;
    }>;

    expect(list).toHaveLength(3);

    const helpView = list.find((a) => a.id === helpCreated.id)!;
    expect(helpView.kind).toBe("help");
    expect(helpView.elderId).toBe(elderId);
    expect(helpView.elderName).toBe("Amma");
    expect(helpView.seen).toBe(false);
    expect(helpView.summary).toContain(
      'Amma needs help with "Change Swiggy Delivery Address"'
    );
    expect(helpView.summary).toContain("step 2 of 4:");
    expect(helpView.summary).not.toContain("Injected custom text");
    expect(helpView.summary).not.toContain("secret words");

    const scamView = list.find((a) => a.kind === "scam")!;
    expect(scamView.reason).toBe("otp_pin");
    expect(scamView.summary).toBe(
      "Amma was asked for an OTP or PIN. BharatByte warned them not to share it."
    );

    const genericHelpView = list.find(
      (a) => a.kind === "help" && a.id !== helpCreated.id
    )!;
    expect(genericHelpView.summary).toBe("Amma asked for help.");
  });

  it("unpaired or revoked elders get 401 when posting alerts", async () => {
    const noCookieRes = await postAlert(
      makePost(`${ORIGIN}/api/alerts`, { kind: "help" })
    );
    expect(noCookieRes.status).toBe(401);
    expect(noCookieRes.headers.get("cache-control")).toBe("no-store");

    const { familyCookie, elderCookie, elderId } =
      await setupFamilyAndPairedElder();

    const revokeRes = await revokeElder(
      makePost(
        `${ORIGIN}/api/family/elders/${elderId}/revoke`,
        {},
        familyCookie
      ),
      { params: Promise.resolve({ id: elderId }) }
    );
    expect(revokeRes.status).toBe(200);

    const afterRevokeRes = await postAlert(
      makePost(`${ORIGIN}/api/alerts`, { kind: "scam" }, elderCookie)
    );
    expect(afterRevokeRes.status).toBe(401);
  });

  it("isolates families: Family A cannot see or mark Family B alerts as seen", async () => {
    const famA = await setupFamilyAndPairedElder("Family A", "Appa A");
    const famB = await setupFamilyAndPairedElder("Family B", "Amma B");

    const createB = await postAlert(
      makePost(`${ORIGIN}/api/alerts`, { kind: "help" }, famB.elderCookie)
    );
    expect(createB.status).toBe(201);
    const { id: alertBId } = (await createB.json()) as { id: string };

    // Family A list must be empty
    const listARes = await getAlerts(
      new Request(`${ORIGIN}/api/alerts`, {
        headers: { cookie: famA.familyCookie },
      })
    );
    expect(listARes.status).toBe(200);
    expect(await listARes.json()).toEqual([]);

    // Family A trying to mark Family B's alert seen -> 404
    const seenWrongFam = await postAlertSeen(
      makePost(
        `${ORIGIN}/api/alerts/${alertBId}/seen`,
        {},
        famA.familyCookie
      ),
      { params: Promise.resolve({ id: alertBId }) }
    );
    expect(seenWrongFam.status).toBe(404);
    expect(seenWrongFam.headers.get("cache-control")).toBe("no-store");

    // Family B marks it seen -> 200 and seen becomes true
    const seenRightFam = await postAlertSeen(
      makePost(
        `${ORIGIN}/api/alerts/${alertBId}/seen`,
        {},
        famB.familyCookie
      ),
      { params: Promise.resolve({ id: alertBId }) }
    );
    expect(seenRightFam.status).toBe(200);
    expect(seenRightFam.headers.get("cache-control")).toBe("no-store");

    const listBRes = await getAlerts(
      new Request(`${ORIGIN}/api/alerts`, {
        headers: { cookie: famB.familyCookie },
      })
    );
    const listB = (await listBRes.json()) as Array<{
      id: string;
      seen: boolean;
    }>;
    expect(listB).toHaveLength(1);
    expect(listB[0].seen).toBe(true);
  });

  it("deduplicates identical alerts within 60s (200) and rate-limits the 7th alert in 1 minute (429)", async () => {
    const { elderCookie } = await setupFamilyAndPairedElder();

    const first = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        {
          kind: "help",
          guideId: "whatsapp_video_call",
          stepId: "step_01",
        },
        elderCookie
      )
    );
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { id: string };

    // Duplicate same kind + guideId + stepId within 60s -> 200 same id
    const dup = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        {
          kind: "help",
          guideId: "whatsapp_video_call",
          stepId: "step_01",
        },
        elderCookie
      )
    );
    expect(dup.status).toBe(200);
    const dupBody = (await dup.json()) as { id: string };
    expect(dupBody.id).toBe(firstBody.id);

    // 4 more distinct valid guide/step alerts (calls 3..6) succeed, then 7th -> 429
    const extraPayloads = [
      { kind: "help", guideId: "swiggy_change_address", stepId: "step_01" },
      { kind: "help", guideId: "swiggy_change_address", stepId: "step_02" },
      { kind: "help", guideId: "swiggy_change_address", stepId: "step_03" },
      { kind: "help", guideId: "uber_book_ride", stepId: "step_01" },
    ];
    for (const payload of extraPayloads) {
      const res = await postAlert(
        makePost(`${ORIGIN}/api/alerts`, payload, elderCookie)
      );
      expect(res.status).toBe(201);
    }

    const seventh = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        { kind: "scam", reason: "remote_app" },
        elderCookie
      )
    );
    expect(seventh.status).toBe(429);
    expect(seventh.headers.get("cache-control")).toBe("no-store");
  });

  it("deletes alerts older than 30 days for that family when a new alert arrives", async () => {
    const { familyCookie, elderCookie, elderId } =
      await setupFamilyAndPairedElder();

    // Query familyId from elder row
    const elderRows = await db
      .select()
      .from(schema.elders)
      .where(eq(schema.elders.id, elderId));
    const familyId = elderRows[0].familyId;

    const oldDate = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    const [oldAlert] = await db
      .insert(alerts)
      .values({
        familyId,
        elderId,
        kind: "help",
        summary: "Old alert from last month.",
        createdAt: oldDate,
      })
      .returning();

    const freshRes = await postAlert(
      makePost(`${ORIGIN}/api/alerts`, { kind: "scam" }, elderCookie)
    );
    expect(freshRes.status).toBe(201);

    const listRes = await getAlerts(
      new Request(`${ORIGIN}/api/alerts`, {
        headers: { cookie: familyCookie },
      })
    );
    const list = (await listRes.json()) as Array<{ id: string }>;
    expect(list.some((a) => a.id === oldAlert.id)).toBe(false);
    expect(list).toHaveLength(1);
  });

  it("returns 503 not_configured with Cache-Control: no-store when database is not configured", async () => {
    setTestDb(null);
    delete process.env.DATABASE_URL;

    const resPost = await postAlert(
      makePost(`${ORIGIN}/api/alerts`, { kind: "help" })
    );
    expect(resPost.status).toBe(503);
    expect(resPost.headers.get("cache-control")).toBe("no-store");
    expect(await resPost.json()).toEqual({
      error: {
        code: "not_configured",
        message: "Family features need a database.",
      },
    });

    const resGet = await getAlerts(new Request(`${ORIGIN}/api/alerts`));
    expect(resGet.status).toBe(503);
    expect(resGet.headers.get("cache-control")).toBe("no-store");
  });
});
