// @vitest-environment node
/**
 * Integration tests for Teach-it-once family guide endpoints backed by PGlite
 * with real Drizzle migrations: ownership, server re-lint (422), versioning,
 * restore, delete/removed status, elder GET /api/elder/guides, revocation (401),
 * rate limiting, Cache-Control: no-store, and 503 unconfigured fallback.
 */
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getElderGuides } from "@/app/api/elder/guides/route";
import { POST as revokeElder } from "@/app/api/family/elders/[id]/revoke/route";
import { POST as postElder } from "@/app/api/family/elders/route";
import { GET as getFamilyGuides } from "@/app/api/family/guides/route";
import { POST as postFamily } from "@/app/api/family/route";
import { POST as postRestoreGuide } from "@/app/api/guides/[id]/restore/route";
import { DELETE as deleteGuide } from "@/app/api/guides/[id]/route";
import { POST as postGuideVersion } from "@/app/api/guides/[id]/versions/route";
import { POST as postCompileGuide } from "@/app/api/guides/compile/route";
import { POST as postCreateGuide } from "@/app/api/guides/route";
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

function makeReq(
  method: "POST" | "DELETE",
  url: string,
  body: unknown,
  cookieHeader?: string
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    origin: ORIGIN,
  };
  if (cookieHeader) headers.cookie = cookieHeader;
  return new Request(url, {
    method,
    headers,
    body: JSON.stringify(body),
  });
}

describe("Teach-it-once Family Guides API (PGlite)", () => {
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

  async function setupFamilyWithElder(name = "Family One", elderName = "Amma") {
    const famRes = await postFamily(
      makeReq("POST", `${ORIGIN}/api/family`, { name })
    );
    const famCookie = `bb_family=${encodeURIComponent(
      extractCookie(famRes.headers.get("set-cookie"), "bb_family")
    )}`;

    const elderRes = await postElder(
      makeReq(
        "POST",
        `${ORIGIN}/api/family/elders`,
        { displayName: elderName, language: "ta" },
        famCookie
      )
    );
    const elderData = (await elderRes.json()) as { id: string };

    const pairRes = await postPair(
      makeReq(
        "POST",
        `${ORIGIN}/api/pair`,
        { elderId: elderData.id },
        famCookie
      )
    );
    const { wordCode } = (await pairRes.json()) as { wordCode: string };

    const claimRes = await postPairClaim(
      makeReq("POST", `${ORIGIN}/api/pair/claim`, { wordCode })
    );
    const elderCookie = `bb_elder=${encodeURIComponent(
      extractCookie(claimRes.headers.get("set-cookie"), "bb_elder")
    )}`;

    return { famCookie, elderCookie, elderId: elderData.id };
  }

  it("rejects unsafe guides on POST /api/guides with 422 even if client skipped compile", async () => {
    const { famCookie, elderId } = await setupFamilyWithElder();

    const unsafeRes = await postCreateGuide(
      makeReq(
        "POST",
        `${ORIGIN}/api/guides`,
        {
          elderId,
          guide: {
            app_id: "youtube",
            guide_id: "fam_unsafe",
            guide_version: "1",
            source: "family",
            languages: ["ta"],
            title: { ta: "Unsafe guide" },
            start_phrases: ["Unsafe"],
            steps: [
              {
                step_id: "step_01",
                screen: "real_app",
                target: null,
                instruction_text: { ta: "OTP podu Submit press pannu" },
                simple_text: { ta: "OTP podu" },
                expected_screen_keywords: [],
                completion_signal: "user_says_done",
                next_step: null,
                target_words: ["Submit"],
              },
            ],
          },
        },
        famCookie
      )
    );

    expect(unsafeRes.status).toBe(422);
    expect(unsafeRes.headers.get("cache-control")).toBe("no-store");
    const body = (await unsafeRes.json()) as {
      error: { code: string };
      problems: Array<{ stepIndex: number; reason: string }>;
    };
    expect(body.error.code).toBe("unsafe_guide");
    expect(body.problems.length).toBeGreaterThan(0);
  });

  it("enforces family ownership (404), increments versions, restores older versions, hides deleted guides, and blocks revoked elders (401)", async () => {
    const famA = await setupFamilyWithElder("Family A", "Amma");
    const famB = await setupFamilyWithElder("Family B", "Appa");

    // 1. Compile does not save anything
    const compileRes = await postCompileGuide(
      makeReq(
        "POST",
        `${ORIGIN}/api/guides/compile`,
        {
          elderId: famA.elderId,
          language: "ta",
          app: "YouTube",
          task: "Paatu ketka",
          dictatedText:
            "Open YouTube apram mela irukkura Search-a thodunga then tap 'Play'",
        },
        famA.famCookie
      )
    );
    expect(compileRes.status).toBe(200);
    expect(compileRes.headers.get("cache-control")).toBe("no-store");
    const compiled = (await compileRes.json()) as {
      draft: Record<string, unknown>;
      safety: { ok: boolean; problems: unknown[] };
    };
    expect(compiled.safety.ok).toBe(true);

    // Confirm compile alone left elder guides empty
    const emptyElderRes = await getElderGuides(
      new Request(`${ORIGIN}/api/elder/guides`, {
        headers: { cookie: famA.elderCookie },
      })
    );
    expect(emptyElderRes.status).toBe(200);
    expect(emptyElderRes.headers.get("cache-control")).toBe("no-store");
    expect(await emptyElderRes.json()).toEqual([]);

    // 2. Family B cannot compile or save for Family A's elder (404)
    const famBCompile = await postCompileGuide(
      makeReq(
        "POST",
        `${ORIGIN}/api/guides/compile`,
        {
          elderId: famA.elderId,
          language: "ta",
          app: "YouTube",
          task: "Hijack",
          steps: ["Tap Search"],
        },
        famB.famCookie
      )
    );
    expect(famBCompile.status).toBe(404);

    // 3. Family A saves v1
    const saveV1Res = await postCreateGuide(
      makeReq(
        "POST",
        `${ORIGIN}/api/guides`,
        { elderId: famA.elderId, guide: compiled.draft },
        famA.famCookie
      )
    );
    expect(saveV1Res.status).toBe(201);
    expect(saveV1Res.headers.get("cache-control")).toBe("no-store");
    const v1Data = (await saveV1Res.json()) as {
      id: string;
      guideId: string;
      version: number;
      guide: {
        title: { ta: string };
        steps: Array<{ instruction_text: { ta: string } }>;
      };
    };
    expect(v1Data.version).toBe(1);

    // 4. Family B gets 404 on version, restore, delete, and family list for Family A's resources
    expect(
      (
        await postGuideVersion(
          makeReq(
            "POST",
            `${ORIGIN}/api/guides/${v1Data.id}/versions`,
            { guide: compiled.draft },
            famB.famCookie
          ),
          { params: Promise.resolve({ id: v1Data.id }) }
        )
      ).status
    ).toBe(404);
    expect(
      (
        await postRestoreGuide(
          makeReq(
            "POST",
            `${ORIGIN}/api/guides/${v1Data.id}/restore`,
            { version: 1 },
            famB.famCookie
          ),
          { params: Promise.resolve({ id: v1Data.id }) }
        )
      ).status
    ).toBe(404);
    expect(
      (
        await deleteGuide(
          makeReq(
            "DELETE",
            `${ORIGIN}/api/guides/${v1Data.id}`,
            {},
            famB.famCookie
          ),
          { params: Promise.resolve({ id: v1Data.id }) }
        )
      ).status
    ).toBe(404);
    expect(
      (
        await getFamilyGuides(
          new Request(
            `${ORIGIN}/api/family/guides?elderId=${famA.elderId}`,
            { headers: { cookie: famB.famCookie } }
          )
        )
      ).status
    ).toBe(404);

    // 5. Save v2 with updated title -> version increments to 2
    const v2Input = {
      ...v1Data.guide,
      title: { ta: "Paatu ketka v2" },
    };
    const saveV2Res = await postGuideVersion(
      makeReq(
        "POST",
        `${ORIGIN}/api/guides/${v1Data.id}/versions`,
        { guide: v2Input },
        famA.famCookie
      ),
      { params: Promise.resolve({ id: v1Data.id }) }
    );
    expect(saveV2Res.status).toBe(201);
    const v2Data = (await saveV2Res.json()) as { version: number };
    expect(v2Data.version).toBe(2);

    // 6. Restore v1 -> creates v3 with v1's title and updates currentVersion
    const restoreRes = await postRestoreGuide(
      makeReq(
        "POST",
        `${ORIGIN}/api/guides/${v1Data.id}/restore`,
        { version: 1 },
        famA.famCookie
      ),
      { params: Promise.resolve({ id: v1Data.id }) }
    );
    expect(restoreRes.status).toBe(201);
    const restoredData = (await restoreRes.json()) as {
      version: number;
      restoredFrom: number;
      guide: { title: { ta: string }; guide_version: string };
    };
    expect(restoredData.version).toBe(3);
    expect(restoredData.restoredFrom).toBe(1);
    expect(restoredData.guide.title.ta).toBe("Paatu ketka");

    // 7. Family GET /api/family/guides shows v3 active and all 3 versions
    const listFamRes = await getFamilyGuides(
      new Request(`${ORIGIN}/api/family/guides?elderId=${famA.elderId}`, {
        headers: { cookie: famA.famCookie },
      })
    );
    expect(listFamRes.status).toBe(200);
    expect(listFamRes.headers.get("cache-control")).toBe("no-store");
    const listFam = (await listFamRes.json()) as Array<{
      currentVersion: number;
      versions: Array<{ version: number }>;
    }>;
    expect(listFam).toHaveLength(1);
    expect(listFam[0].currentVersion).toBe(3);
    expect(listFam[0].versions.map((v) => v.version)).toEqual([3, 2, 1]);

    // 8. Elder sees v3 published guide
    const elderGuidesRes = await getElderGuides(
      new Request(`${ORIGIN}/api/elder/guides`, {
        headers: { cookie: famA.elderCookie },
      })
    );
    expect(elderGuidesRes.status).toBe(200);
    const elderGuides = (await elderGuidesRes.json()) as Array<{
      guide_id: string;
      guide_version: string;
    }>;
    expect(elderGuides).toHaveLength(1);
    expect(elderGuides[0].guide_version).toBe("3");

    // 9. DELETE removes it from elder's list
    const delRes = await deleteGuide(
      makeReq(
        "DELETE",
        `${ORIGIN}/api/guides/${v1Data.id}`,
        {},
        famA.famCookie
      ),
      { params: Promise.resolve({ id: v1Data.id }) }
    );
    expect(delRes.status).toBe(200);
    expect(delRes.headers.get("cache-control")).toBe("no-store");

    const afterDeleteElder = await getElderGuides(
      new Request(`${ORIGIN}/api/elder/guides`, {
        headers: { cookie: famA.elderCookie },
      })
    );
    expect(await afterDeleteElder.json()).toEqual([]);

    // 10. Revoke elder -> old elder cookie gets 401
    await revokeElder(
      makeReq(
        "POST",
        `${ORIGIN}/api/family/elders/${famA.elderId}/revoke`,
        {},
        famA.famCookie
      ),
      { params: Promise.resolve({ id: famA.elderId }) }
    );
    const revokedRes = await getElderGuides(
      new Request(`${ORIGIN}/api/elder/guides`, {
        headers: { cookie: famA.elderCookie },
      })
    );
    expect(revokedRes.status).toBe(401);
    expect(revokedRes.headers.get("cache-control")).toBe("no-store");
  });

  it("rate limits POST /api/guides/compile after 10 requests/min and returns 503 without DB", async () => {
    const { famCookie, elderId } = await setupFamilyWithElder();

    for (let i = 0; i < 10; i++) {
      const res = await postCompileGuide(
        makeReq(
          "POST",
          `${ORIGIN}/api/guides/compile`,
          {
            elderId,
            language: "en",
            app: "YouTube",
            task: "Play music",
            steps: ["Tap Search"],
          },
          famCookie
        )
      );
      expect(res.status).toBe(200);
    }

    const eleventh = await postCompileGuide(
      makeReq(
        "POST",
        `${ORIGIN}/api/guides/compile`,
        {
          elderId,
          language: "en",
          app: "YouTube",
          task: "Play music",
          steps: ["Tap Search"],
        },
        famCookie
      )
    );
    expect(eleventh.status).toBe(429);
    expect(eleventh.headers.get("cache-control")).toBe("no-store");

    setTestDb(null);
    delete process.env.DATABASE_URL;
    const unconfigured = await getElderGuides(
      new Request(`${ORIGIN}/api/elder/guides`)
    );
    expect(unconfigured.status).toBe(503);
    expect(unconfigured.headers.get("cache-control")).toBe("no-store");
  });
});
