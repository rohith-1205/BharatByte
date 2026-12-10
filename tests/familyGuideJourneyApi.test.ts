// @vitest-environment node
/**
 * Integration tests covering Step A (compile + publish + edit Tamil, Hindi,
 * and English family guides including a teach request) and end-to-end API
 * sync / teach-alert / publish / elder retrieval backed by PGlite.
 */
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as getAlerts, POST as postAlert } from "@/app/api/alerts/route";
import { GET as getElderGuides } from "@/app/api/elder/guides/route";
import { POST as revokeElder } from "@/app/api/family/elders/[id]/revoke/route";
import { POST as postElder } from "@/app/api/family/elders/route";
import { POST as postFamily } from "@/app/api/family/route";
import { DELETE as deleteGuide } from "@/app/api/guides/[id]/route";
import { POST as postGuideVersion } from "@/app/api/guides/[id]/versions/route";
import { POST as postCompileGuide } from "@/app/api/guides/compile/route";
import { POST as postCreateGuide } from "@/app/api/guides/route";
import { POST as postPairClaim } from "@/app/api/pair/claim/route";
import { POST as postPair } from "@/app/api/pair/route";
import type { GuideV2 } from "@/lib/contracts/guide";
import { setTestDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { clearRateLimits } from "@/lib/security/rateLimit";

const ORIGIN = "http://localhost:3000";

function extractCookie(setCookieHeader: string | null, name: string): string {
  const match = setCookieHeader?.match(new RegExp(`${name}=([^;]+)`));
  expect(match?.[1]).toBeTruthy();
  return decodeURIComponent(match![1]);
}

function postJson(url: string, body: unknown, cookieHeader?: string): Request {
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

describe("Family guide journey Step A & E2E API (PGlite)", () => {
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

  async function setupFamilyAndElder(language: "ta" | "hi" | "en", name: string) {
    const famRes = await postFamily(
      postJson(`${ORIGIN}/api/family`, { name: `${name}'s Family` })
    );
    expect(famRes.status).toBe(201);
    const familyCookie = `bb_family=${encodeURIComponent(
      extractCookie(famRes.headers.get("set-cookie"), "bb_family")
    )}`;

    const elderRes = await postElder(
      postJson(
        `${ORIGIN}/api/family/elders`,
        { displayName: name, language },
        familyCookie
      )
    );
    expect(elderRes.status).toBe(201);
    const elder = (await elderRes.json()) as { id: string };

    const pairRes = await postPair(
      postJson(`${ORIGIN}/api/pair`, { elderId: elder.id }, familyCookie)
    );
    expect(pairRes.status).toBe(201);
    const { wordCode } = (await pairRes.json()) as { wordCode: string };

    const claimRes = await postPairClaim(
      postJson(`${ORIGIN}/api/pair/claim`, { wordCode })
    );
    expect(claimRes.status).toBe(200);
    const elderCookie = `bb_elder=${encodeURIComponent(
      extractCookie(claimRes.headers.get("set-cookie"), "bb_elder")
    )}`;

    return { familyCookie, elderId: elder.id, elderCookie };
  }

  function assertValidChain(guide: GuideV2, lang: "ta" | "hi" | "en") {
    expect(guide.source).toBe("family");
    expect(guide.languages).toEqual([lang]);
    expect(guide.title[lang]?.trim().length).toBeGreaterThan(0);
    expect(guide.steps.length).toBeGreaterThanOrEqual(1);
    guide.steps.forEach((step, idx) => {
      expect(step.step_id).toBe(`step_0${idx + 1}`);
      expect(step.instruction_text[lang]?.trim().length).toBeGreaterThan(0);
      expect(step.simple_text[lang]?.trim().length).toBeGreaterThan(0);
      expect(Array.isArray(step.target_words)).toBe(true);
      expect(step.next_step).toBe(
        idx < guide.steps.length - 1 ? `step_0${idx + 2}` : null
      );
    });
  }

  it("Step A: compiles and publishes valid guides in Tamil, Hindi, and English and increments guide_version on edit", async () => {
    const scenarios = [
      {
        lang: "ta" as const,
        app: "Swiggy",
        task: "On Swiggy: How to reorder dinner?",
        steps: [
          "கீழே உள்ள 'Reorder' பட்டனைத் தட்டவும்.",
          "இப்போது 'View Cart' பட்டனைத் தட்டவும்.",
        ],
        editedStep2: "கீழே பச்சை நிற 'View Cart' பட்டனைத் தட்டவும்.",
      },
      {
        lang: "hi" as const,
        app: "YouTube",
        task: "गाना खोजें",
        steps: [
          "ऊपर 'Search' आइकन दबाएँ।",
          "गाने का नाम लिखकर 'Search' दबाएँ।",
        ],
        editedStep2: "पसंद का गाना चुनने के लिए पहले परिणाम पर टैप करें।",
      },
      {
        lang: "en" as const,
        app: "YouTube",
        task: "Play bhajans",
        steps: [
          "Tap the 'Search' box at the top.",
          "Type bhajans and tap 'Play'.",
        ],
        editedStep2: "Tap the first video card to play.",
      },
    ];

    for (const item of scenarios) {
      const { familyCookie, elderId, elderCookie } = await setupFamilyAndElder(
        item.lang,
        `Elder_${item.lang}`
      );

      const compileRes = await postCompileGuide(
        postJson(
          `${ORIGIN}/api/guides/compile`,
          {
            elderId,
            language: item.lang,
            app: item.app,
            task: item.task,
            steps: item.steps,
          },
          familyCookie
        )
      );
      expect(compileRes.status).toBe(200);
      const compiled = (await compileRes.json()) as {
        draft: GuideV2;
        safety: { ok: boolean };
      };
      expect(compiled.safety.ok).toBe(true);
      assertValidChain(compiled.draft, item.lang);

      // Teach-request prefix "On Swiggy: How to reorder dinner?" should also leave a voice-matchable phrase.
      if (item.task.startsWith("On Swiggy:")) {
        expect(compiled.draft.start_phrases).toContain("How to reorder dinner");
      }

      const publishRes = await postCreateGuide(
        postJson(
          `${ORIGIN}/api/guides`,
          { elderId, guide: compiled.draft },
          familyCookie
        )
      );
      expect(publishRes.status).toBe(201);
      const published = (await publishRes.json()) as {
        id: string;
        version: number;
      };
      expect(published.version).toBe(1);

      // Edit to create v2 and verify guide_version increments to "2".
      const editedDraft: GuideV2 = {
        ...compiled.draft,
        steps: [
          compiled.draft.steps[0],
          {
            ...compiled.draft.steps[1],
            instruction_text: { [item.lang]: item.editedStep2 },
            simple_text: { [item.lang]: item.editedStep2 },
          },
        ],
      };
      const editRes = await postGuideVersion(
        postJson(
          `${ORIGIN}/api/guides/${published.id}/versions`,
          { guide: editedDraft },
          familyCookie
        ),
        { params: Promise.resolve({ id: published.id }) }
      );
      expect(editRes.status).toBe(201);

      const elderGuidesRes = await getElderGuides(
        new Request(`${ORIGIN}/api/elder/guides`, {
          method: "GET",
          headers: { cookie: elderCookie },
        })
      );
      expect(elderGuidesRes.status).toBe(200);
      const elderGuides = (await elderGuidesRes.json()) as GuideV2[];
      expect(elderGuides).toHaveLength(1);
      expect(elderGuides[0].guide_version).toBe("2");
      assertValidChain(elderGuides[0], item.lang);
      expect(elderGuides[0].steps[1].instruction_text[item.lang]).toBe(
        item.editedStep2
      );

      // Unpublish/delete -> disappears from elder guides; revoke -> 401.
      const delRes = await deleteGuide(
        new Request(`${ORIGIN}/api/guides/${published.id}`, {
          method: "DELETE",
          headers: {
            "content-type": "application/json",
            origin: ORIGIN,
            cookie: familyCookie,
          },
        }),
        { params: Promise.resolve({ id: published.id }) }
      );
      expect(delRes.status).toBe(200);

      const afterDelRes = await getElderGuides(
        new Request(`${ORIGIN}/api/elder/guides`, {
          method: "GET",
          headers: { cookie: elderCookie },
        })
      );
      expect(await afterDelRes.json()).toEqual([]);

      await revokeElder(
        new Request(`${ORIGIN}/api/family/elders/${elderId}/revoke`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: ORIGIN,
            cookie: familyCookie,
          },
        }),
        { params: Promise.resolve({ id: elderId }) }
      );
      const revokedRes = await getElderGuides(
        new Request(`${ORIGIN}/api/elder/guides`, {
          method: "GET",
          headers: { cookie: elderCookie },
        })
      );
      expect(revokedRes.status).toBe(401);
    }
  });

  it("E2E API: teach request alert leads to published Tamil guide retrieved by elder", async () => {
    const { familyCookie, elderId, elderCookie } = await setupFamilyAndElder(
      "ta",
      "Amma"
    );

    const alertRes = await postAlert(
      postJson(
        `${ORIGIN}/api/alerts`,
        {
          kind: "teach",
          requestText: "On Swiggy: How to reorder dinner?",
        },
        elderCookie
      )
    );
    expect(alertRes.status).toBe(201);

    const alertsRes = await getAlerts(
      new Request(`${ORIGIN}/api/alerts`, {
        method: "GET",
        headers: { cookie: familyCookie },
      })
    );
    const alerts = (await alertsRes.json()) as Array<{
      kind: string;
      summary: string;
    }>;
    expect(alerts[0].kind).toBe("teach");
    expect(alerts[0].summary).toContain("On Swiggy: How to reorder dinner?");

    const compileRes = await postCompileGuide(
      postJson(
        `${ORIGIN}/api/guides/compile`,
        {
          elderId,
          language: "ta",
          app: "Swiggy",
          task: "On Swiggy: How to reorder dinner?",
          steps: [
            "கீழே உள்ள 'Reorder' பட்டனைத் தட்டவும்.",
            "இப்போது 'View Cart' பட்டனைத் தட்டவும்.",
          ],
        },
        familyCookie
      )
    );
    const { draft } = (await compileRes.json()) as { draft: GuideV2 };
    const pubRes = await postCreateGuide(
      postJson(`${ORIGIN}/api/guides`, { elderId, guide: draft }, familyCookie)
    );
    expect(pubRes.status).toBe(201);

    const elderGuidesRes = await getElderGuides(
      new Request(`${ORIGIN}/api/elder/guides`, {
        method: "GET",
        headers: { cookie: elderCookie },
      })
    );
    const guides = (await elderGuidesRes.json()) as GuideV2[];
    expect(guides).toHaveLength(1);
    expect(guides[0].languages).toEqual(["ta"]);
    expect(guides[0].start_phrases).toContain("How to reorder dinner");
  });
});
