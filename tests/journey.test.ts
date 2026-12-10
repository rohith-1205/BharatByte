// @vitest-environment node
/**
 * End-to-end server product journey test through the real Next.js API route handlers
 * backed by in-memory PGlite and Drizzle migrations (zero network calls).
 */
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postAlertSeen } from "@/app/api/alerts/[id]/seen/route";
import { GET as getAlerts, POST as postAlert } from "@/app/api/alerts/route";
import { GET as getElderMe } from "@/app/api/elder/me/route";
import { POST as revokeElder } from "@/app/api/family/elders/[id]/revoke/route";
import { POST as postElder } from "@/app/api/family/elders/route";
import { GET as getFamily, POST as postFamily } from "@/app/api/family/route";
import { POST as postPairClaim } from "@/app/api/pair/claim/route";
import { POST as postPair } from "@/app/api/pair/route";
import { setTestDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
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

describe("Full product API journey (PGlite)", () => {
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

  it("runs complete family -> pair -> claim -> scam & help alerts -> seen -> revoke flow and enforces Family B isolation", async () => {
    // 1. Family A signs up
    const famARes = await postFamily(
      makePost(`${ORIGIN}/api/family`, { name: "Rajan Family" })
    );
    expect(famARes.status).toBe(201);
    expect(famARes.headers.get("cache-control")).toBe("no-store");
    const famACookie = `bb_family=${encodeURIComponent(
      extractCookie(famARes.headers.get("set-cookie"), "bb_family")
    )}`;

    // 2. Add parent "Amma" (Tamil)
    const addRes = await postElder(
      makePost(
        `${ORIGIN}/api/family/elders`,
        { displayName: "Amma", language: "ta" },
        famACookie
      )
    );
    expect(addRes.status).toBe(201);
    const elder = (await addRes.json()) as { id: string };

    // 3. Create pairing code
    const pairRes = await postPair(
      makePost(`${ORIGIN}/api/pair`, { elderId: elder.id }, famACookie)
    );
    expect(pairRes.status).toBe(201);
    const { wordCode } = (await pairRes.json()) as { wordCode: string };
    expect(wordCode).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);

    // 4. Claim pairing code -> sets bb_elder cookie
    const claimRes = await postPairClaim(
      makePost(`${ORIGIN}/api/pair/claim`, { wordCode })
    );
    expect(claimRes.status).toBe(200);
    expect(await claimRes.json()).toEqual({ elderName: "Amma", language: "ta" });
    const elderCookie = `bb_elder=${encodeURIComponent(
      extractCookie(claimRes.headers.get("set-cookie"), "bb_elder")
    )}`;

    // 5. GET /api/elder/me confirms Amma
    const meRes = await getElderMe(
      new Request(`${ORIGIN}/api/elder/me`, {
        headers: { cookie: elderCookie },
      })
    );
    expect(meRes.status).toBe(200);
    expect(await meRes.json()).toEqual({
      elderName: "Amma",
      language: "ta",
      familyName: "Rajan Family",
      pairedAt: expect.any(String),
      contacts: [],
    });

    // 6. Elder sends a scam alert (otp_pin) and a help alert (guide + step)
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
    const scamCreated = (await scamRes.json()) as { id: string };

    const helpRes = await postAlert(
      makePost(
        `${ORIGIN}/api/alerts`,
        {
          kind: "help",
          guideId: "swiggy_change_address",
          stepId: "step_02",
        },
        elderCookie
      )
    );
    expect(helpRes.status).toBe(201);
    const helpCreated = (await helpRes.json()) as { id: string };

    // 7. Family A GET /api/alerts returns both with templated summaries
    const alertsRes = await getAlerts(
      new Request(`${ORIGIN}/api/alerts`, {
        headers: { cookie: famACookie },
      })
    );
    expect(alertsRes.status).toBe(200);
    const alertsList = (await alertsRes.json()) as Array<{
      id: string;
      elderName: string;
      kind: string;
      reason?: string;
      summary: string;
      seen: boolean;
    }>;
    expect(alertsList).toHaveLength(2);

    const scamView = alertsList.find((a) => a.id === scamCreated.id)!;
    expect(scamView.summary).toBe(
      "Amma was asked for an OTP or PIN. BharatByte warned them not to share it."
    );
    expect(scamView.seen).toBe(false);

    const helpView = alertsList.find((a) => a.id === helpCreated.id)!;
    expect(helpView.summary).toBe(
      'Amma needs help with "Change Swiggy Delivery Address", step 2 of 4: Tap \'Add New Address\' near the top.'
    );
    expect(helpView.seen).toBe(false);

    // 8. Mark scam alert seen
    const seenRes = await postAlertSeen(
      makePost(
        `${ORIGIN}/api/alerts/${scamCreated.id}/seen`,
        {},
        famACookie
      ),
      { params: Promise.resolve({ id: scamCreated.id }) }
    );
    expect(seenRes.status).toBe(200);

    const afterSeenRes = await getAlerts(
      new Request(`${ORIGIN}/api/alerts`, {
        headers: { cookie: famACookie },
      })
    );
    const afterSeenList = (await afterSeenRes.json()) as Array<{
      id: string;
      seen: boolean;
    }>;
    expect(afterSeenList.find((a) => a.id === scamCreated.id)?.seen).toBe(true);
    expect(afterSeenList.find((a) => a.id === helpCreated.id)?.seen).toBe(false);

    // 9. Family B cannot see any of Family A's family, elders, or alerts
    const famBRes = await postFamily(
      makePost(`${ORIGIN}/api/family`, { name: "Other Family" })
    );
    expect(famBRes.status).toBe(201);
    const famBCookie = `bb_family=${encodeURIComponent(
      extractCookie(famBRes.headers.get("set-cookie"), "bb_family")
    )}`;

    const famBDashRes = await getFamily(
      new Request(`${ORIGIN}/api/family`, {
        headers: { cookie: famBCookie },
      })
    );
    expect(famBDashRes.status).toBe(200);
    const famBDash = (await famBDashRes.json()) as { elders: unknown[] };
    expect(famBDash.elders).toEqual([]);

    const famBAlertsRes = await getAlerts(
      new Request(`${ORIGIN}/api/alerts`, {
        headers: { cookie: famBCookie },
      })
    );
    expect(famBAlertsRes.status).toBe(200);
    expect(await famBAlertsRes.json()).toEqual([]);

    const famBMarkSeen = await postAlertSeen(
      makePost(
        `${ORIGIN}/api/alerts/${helpCreated.id}/seen`,
        {},
        famBCookie
      ),
      { params: Promise.resolve({ id: helpCreated.id }) }
    );
    expect(famBMarkSeen.status).toBe(404);

    const famBRevoke = await revokeElder(
      makePost(
        `${ORIGIN}/api/family/elders/${elder.id}/revoke`,
        {},
        famBCookie
      ),
      { params: Promise.resolve({ id: elder.id }) }
    );
    expect(famBRevoke.status).toBe(404);

    // 10. Revoke elder -> old elder cookie gets 401 on /api/elder/me and /api/alerts
    const revokeRes = await revokeElder(
      makePost(
        `${ORIGIN}/api/family/elders/${elder.id}/revoke`,
        {},
        famACookie
      ),
      { params: Promise.resolve({ id: elder.id }) }
    );
    expect(revokeRes.status).toBe(200);

    const meAfterRevoke = await getElderMe(
      new Request(`${ORIGIN}/api/elder/me`, {
        headers: { cookie: elderCookie },
      })
    );
    expect(meAfterRevoke.status).toBe(401);

    const alertAfterRevoke = await postAlert(
      makePost(`${ORIGIN}/api/alerts`, { kind: "help" }, elderCookie)
    );
    expect(alertAfterRevoke.status).toBe(401);
  });
});
