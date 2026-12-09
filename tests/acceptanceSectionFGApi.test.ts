// @vitest-environment node
/**
 * Acceptance API test for F6 cascade deletion across codes, alerts, and family guides.
 */
import path from "node:path";
import { eq } from "drizzle-orm";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as postAlert } from "@/app/api/alerts/route";
import { DELETE as deleteElder } from "@/app/api/family/elders/[id]/route";
import { POST as postElder } from "@/app/api/family/elders/route";
import { POST as postFamily } from "@/app/api/family/route";
import { POST as postGuide } from "@/app/api/guides/route";
import { POST as postPairClaim } from "@/app/api/pair/claim/route";
import { POST as postPair } from "@/app/api/pair/route";
import { setTestDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { alerts, familyGuides, guideVersions, pairingCodes } from "@/lib/db/schema";
import { clearRateLimits } from "@/lib/security/rateLimit";

const ORIGIN = "http://localhost:3000";

function extractCookie(setCookieHeader: string | null, name: string): string {
  const match = setCookieHeader?.match(new RegExp(`${name}=([^;]+)`));
  expect(match?.[1]).toBeTruthy();
  return decodeURIComponent(match![1]);
}

describe("Section F acceptance API check (F6 full cascade)", () => {
  let pglite: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    clearRateLimits();
    pglite = new PGlite();
    db = drizzle(pglite, { schema });
    await migrate(db, {
      migrationsFolder: path.join(process.cwd(), "drizzle"),
    });
    setTestDb(db);
  });

  afterEach(async () => {
    setTestDb(null);
    await pglite.close();
  });

  it("F6: deleting an elder removes all linked pairing codes, alerts, and guides", async () => {
    const famRes = await postFamily(
      new Request(`${ORIGIN}/api/family`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Cascade Family" }),
      })
    );
    const familyCookie = extractCookie(famRes.headers.get("set-cookie"), "bb_family");

    const elderRes = await postElder(
      new Request(`${ORIGIN}/api/family/elders`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${familyCookie}`,
        },
        body: JSON.stringify({ displayName: "Thatha", language: "en" }),
      })
    );
    const elder = (await elderRes.json()) as { id: string };

    const pairRes = await postPair(
      new Request(`${ORIGIN}/api/pair`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${familyCookie}`,
        },
        body: JSON.stringify({ elderId: elder.id }),
      })
    );
    const { wordCode } = (await pairRes.json()) as { wordCode: string };

    const claimRes = await postPairClaim(
      new Request(`${ORIGIN}/api/pair/claim`, {
        method: "POST",
        headers: { Origin: ORIGIN, "Content-Type": "application/json" },
        body: JSON.stringify({ wordCode }),
      })
    );
    const elderCookie = extractCookie(claimRes.headers.get("set-cookie"), "bb_elder");

    await postAlert(
      new Request(`${ORIGIN}/api/alerts`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_elder=${elderCookie}`,
        },
        body: JSON.stringify({ kind: "help" }),
      })
    );

    const guideRes = await postGuide(
      new Request(`${ORIGIN}/api/guides`, {
        method: "POST",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${familyCookie}`,
        },
        body: JSON.stringify({
          elderId: elder.id,
          guide: {
            guide_id: "fam_cascade_test",
            source: "family",
            languages: ["en"],
            app_id: "youtube",
            app_name: "YouTube",
            title: { en: "Play song" },
            start_phrases: ["play song"],
            steps: [
              {
                step_id: "step_01",
                screen: "real_app",
                instruction_text: { en: "Tap Search in YouTube" },
                simple_text: { en: "Tap Search" },
                target: null,
                target_words: ["Search"],
                expected_screen_keywords: ["Search"],
                completion_signal: "user_says_done",
                next_step: null,
              },
            ],
          },
        }),
      })
    );
    expect(guideRes.status).toBe(201);

    const delRes = await deleteElder(
      new Request(`${ORIGIN}/api/family/elders/${elder.id}`, {
        method: "DELETE",
        headers: {
          Origin: ORIGIN,
          "Content-Type": "application/json",
          Cookie: `bb_family=${familyCookie}`,
        },
      }),
      { params: Promise.resolve({ id: elder.id }) }
    );
    expect(delRes.status).toBe(200);

    expect(
      await db.select().from(pairingCodes).where(eq(pairingCodes.elderId, elder.id))
    ).toHaveLength(0);
    expect(
      await db.select().from(alerts).where(eq(alerts.elderId, elder.id))
    ).toHaveLength(0);
    expect(
      await db.select().from(familyGuides).where(eq(familyGuides.elderId, elder.id))
    ).toHaveLength(0);
    expect(await db.select().from(guideVersions)).toHaveLength(0);
  });
});
