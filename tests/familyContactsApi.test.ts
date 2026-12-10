// @vitest-environment node
/**
 * Unit + PGlite API integration tests for server-backed family contacts,
 * phone normalization/links (lib/phone.ts), elder phone sharing consent,
 * cross-family isolation (404), cross-origin blocks (403), revocation (401),
 * and privacy checks ensuring phone numbers never enter alerts or AI prompts.
 */
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getAlerts, POST as postAlert } from "@/app/api/alerts/route";
import { GET as getElderMe } from "@/app/api/elder/me/route";
import {
  DELETE as deleteContact,
  PATCH as patchContact,
} from "@/app/api/family/contacts/[id]/route";
import {
  GET as getContacts,
  POST as postContact,
} from "@/app/api/family/contacts/route";
import { PATCH as patchElder } from "@/app/api/family/elders/[id]/route";
import { POST as revokeElder } from "@/app/api/family/elders/[id]/revoke/route";
import { POST as postElder } from "@/app/api/family/elders/route";
import { GET as getFamily, POST as postFamily } from "@/app/api/family/route";
import { POST as postPairClaim } from "@/app/api/pair/claim/route";
import { POST as postPair } from "@/app/api/pair/route";
import { POST as postScreenAsk } from "@/app/api/screen/ask/route";
import { setTestDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import {
  formatPhoneForDisplay,
  normalizeIndianPhone,
  telHref,
  waHref,
} from "@/lib/phone";
import { clearRateLimits } from "@/lib/security/rateLimit";

const ORIGIN = "http://localhost:3000";

function extractCookie(setCookieHeader: string | null, name: string): string {
  const match = setCookieHeader?.match(new RegExp(`${name}=([^;]+)`));
  expect(match?.[1]).toBeTruthy();
  return decodeURIComponent(match![1]);
}

function makeReq(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  body?: unknown,
  cookieHeader?: string,
  origin = ORIGIN
): Request {
  const headers: Record<string, string> = {};
  if (origin) headers.origin = origin;
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookieHeader) headers.cookie = cookieHeader;
  return new Request(url, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("lib/phone helpers", () => {
  it("normalizes Indian mobile formats and valid international E.164, rejecting invalid numbers", () => {
    expect(normalizeIndianPhone("98765 43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("+91 98765-43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("09876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone("919876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone("+1 415-555-0199")).toBe("+14155550199");

    // Rejects Indian numbers not starting 6-9, too short, or junk
    expect(normalizeIndianPhone("5876543210")).toBeNull();
    expect(normalizeIndianPhone("+91 1234567890")).toBeNull();
    expect(normalizeIndianPhone("12345")).toBeNull();
    expect(normalizeIndianPhone("")).toBeNull();

    expect(telHref("98765 43210")).toBe("tel:+919876543210");
    expect(waHref("+91 98765-43210")).toBe("https://wa.me/919876543210");
    expect(waHref("+919876543210", "I'll teach you: Pay order")).toBe(
      "https://wa.me/919876543210?text=I'll%20teach%20you%3A%20Pay%20order"
    );
    expect(formatPhoneForDisplay("+919876543210")).toBe("+91 98765 43210");
  });
});

describe("Family contacts & elder phone APIs (PGlite)", () => {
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
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    setTestDb(null);
    await pglite.close();
  });

  async function setupFamilyAndElder(name: string) {
    const famRes = await postFamily(
      makeReq("POST", `${ORIGIN}/api/family`, { name })
    );
    const familyCookie = `bb_family=${encodeURIComponent(
      extractCookie(famRes.headers.get("set-cookie"), "bb_family")
    )}`;

    const elderRes = await postElder(
      makeReq(
        "POST",
        `${ORIGIN}/api/family/elders`,
        { displayName: "Amma", language: "ta" },
        familyCookie
      )
    );
    const elder = (await elderRes.json()) as { id: string };

    const pairRes = await postPair(
      makeReq("POST", `${ORIGIN}/api/pair`, { elderId: elder.id }, familyCookie)
    );
    const { wordCode } = (await pairRes.json()) as { wordCode: string };

    const claimRes = await postPairClaim(
      makeReq("POST", `${ORIGIN}/api/pair/claim`, { wordCode })
    );
    const elderCookie = `bb_elder=${encodeURIComponent(
      extractCookie(claimRes.headers.get("set-cookie"), "bb_elder")
    )}`;

    return { familyCookie, elderId: elder.id, elderCookie };
  }

  it("enforces contacts CRUD, max 5 limit, cross-origin 403, 404 across families, no-store, and elder/me contacts + revoke 401", async () => {
    const famA = await setupFamilyAndElder("Family A");
    const famB = await setupFamilyAndElder("Family B");

    // Cross-origin POST blocked with 403
    const crossOrigin = await postContact(
      makeReq(
        "POST",
        `${ORIGIN}/api/family/contacts`,
        { name: "Rajan", relation: "Son", phone: "9876543210", whatsapp: true },
        famA.familyCookie,
        "https://evil.example"
      )
    );
    expect(crossOrigin.status).toBe(403);

    // Create 5 contacts cleanly
    let firstId = "";
    for (let i = 1; i <= 5; i += 1) {
      const res = await postContact(
        makeReq(
          "POST",
          `${ORIGIN}/api/family/contacts`,
          {
            name: i === 1 ? "Rajan" : `Relative ${i}`,
            relation: i === 1 ? "Son" : "Daughter",
            phone: `987654321${i - 1}`,
            whatsapp: true,
          },
          famA.familyCookie
        )
      );
      expect(res.status).toBe(201);
      expect(res.headers.get("cache-control")).toBe("no-store");
      const created = (await res.json()) as { id: string; phone: string };
      expect(created.phone).toBe(`+91987654321${i - 1}`);
      if (i === 1) firstId = created.id;
    }

    // 6th contact rejected (max 5)
    const sixth = await postContact(
      makeReq(
        "POST",
        `${ORIGIN}/api/family/contacts`,
        { name: "Extra", phone: "9876543299", whatsapp: false },
        famA.familyCookie
      )
    );
    expect(sixth.status).toBe(400);

    // Family B gets 404 when trying to update or delete Family A's contact
    const crossPatch = await patchContact(
      makeReq(
        "PATCH",
        `${ORIGIN}/api/family/contacts/${firstId}`,
        { name: "Hacked" },
        famB.familyCookie
      ),
      { params: Promise.resolve({ id: firstId }) }
    );
    expect(crossPatch.status).toBe(404);

    const crossDelete = await deleteContact(
      makeReq(
        "DELETE",
        `${ORIGIN}/api/family/contacts/${firstId}`,
        {},
        famB.familyCookie
      ),
      { params: Promise.resolve({ id: firstId }) }
    );
    expect(crossDelete.status).toBe(404);

    // Family A PATCH updates contact
    const updatedRes = await patchContact(
      makeReq(
        "PATCH",
        `${ORIGIN}/api/family/contacts/${firstId}`,
        { relation: "Son", phone: "09988776655", whatsapp: false },
        famA.familyCookie
      ),
      { params: Promise.resolve({ id: firstId }) }
    );
    expect(updatedRes.status).toBe(200);
    const updated = (await updatedRes.json()) as {
      phone: string;
      whatsapp: boolean;
    };
    expect(updated.phone).toBe("+919988776655");
    expect(updated.whatsapp).toBe(false);

    // Family A's elder gets only Family A contacts via GET /api/elder/me
    const meARes = await getElderMe(
      makeReq("GET", `${ORIGIN}/api/elder/me`, undefined, famA.elderCookie)
    );
    expect(meARes.status).toBe(200);
    const meA = (await meARes.json()) as {
      contacts: Array<{ name: string; phone: string }>;
    };
    expect(meA.contacts).toHaveLength(5);
    expect(meA.contacts[0].phone).toBe("+919988776655");

    // Family B's elder sees empty contacts (strict family isolation)
    const meBRes = await getElderMe(
      makeReq("GET", `${ORIGIN}/api/elder/me`, undefined, famB.elderCookie)
    );
    const meB = (await meBRes.json()) as { contacts: unknown[] };
    expect(meB.contacts).toEqual([]);

    // Delete 1 contact -> count drops to 4
    const delRes = await deleteContact(
      makeReq(
        "DELETE",
        `${ORIGIN}/api/family/contacts/${firstId}`,
        {},
        famA.familyCookie
      ),
      { params: Promise.resolve({ id: firstId }) }
    );
    expect(delRes.status).toBe(200);
    const listRes = await getContacts(
      makeReq("GET", `${ORIGIN}/api/family/contacts`, undefined, famA.familyCookie)
    );
    const listData = (await listRes.json()) as { contacts: unknown[] };
    expect(listData.contacts).toHaveLength(4);

    // Revoke elder -> GET /api/elder/me immediately returns 401
    await revokeElder(
      makeReq(
        "POST",
        `${ORIGIN}/api/family/elders/${famA.elderId}/revoke`,
        {},
        famA.familyCookie
      ),
      { params: Promise.resolve({ id: famA.elderId }) }
    );
    const revokedMe = await getElderMe(
      makeReq("GET", `${ORIGIN}/api/elder/me`, undefined, famA.elderCookie)
    );
    expect(revokedMe.status).toBe(401);
  });

  it("enforces elder consent on PATCH /api/family/elders/[id] and never leaks phones in alerts or /api/screen/ask", async () => {
    const fam = await setupFamilyAndElder("Sivakumar Family");
    const secretPhone = "+919876501234";

    // Without consent, setting phone is rejected with 400
    const noConsent = await patchElder(
      makeReq(
        "PATCH",
        `${ORIGIN}/api/family/elders/${fam.elderId}`,
        { phone: secretPhone, phoneConsent: false },
        fam.familyCookie
      ),
      { params: Promise.resolve({ id: fam.elderId }) }
    );
    expect(noConsent.status).toBe(400);

    // With consent, saves normalized E.164 and GET /api/family returns it
    const withConsent = await patchElder(
      makeReq(
        "PATCH",
        `${ORIGIN}/api/family/elders/${fam.elderId}`,
        { phone: "98765 01234", phoneConsent: true },
        fam.familyCookie
      ),
      { params: Promise.resolve({ id: fam.elderId }) }
    );
    expect(withConsent.status).toBe(200);

    const famGet = await getFamily(
      makeReq("GET", `${ORIGIN}/api/family`, undefined, fam.familyCookie)
    );
    const famData = (await famGet.json()) as {
      elders: Array<{ id: string; phone: string | null }>;
    };
    expect(famData.elders[0].phone).toBe(secretPhone);

    // Also add a family contact and confirm its phone stays out of alerts & AI prompts
    await postContact(
      makeReq(
        "POST",
        `${ORIGIN}/api/family/contacts`,
        { name: "Rajan", relation: "Son", phone: "+919112233445", whatsapp: true },
        fam.familyCookie
      )
    );

    await postAlert(
      makeReq(
        "POST",
        `${ORIGIN}/api/alerts`,
        { kind: "help", guideId: "swiggy_change_address", stepId: "step_01" },
        fam.elderCookie
      )
    );
    const alertsRes = await getAlerts(
      makeReq("GET", `${ORIGIN}/api/alerts`, undefined, fam.familyCookie)
    );
    const alertsBody = await alertsRes.text();
    expect(alertsBody).not.toContain("9876501234");
    expect(alertsBody).not.toContain("9112233445");

    // Mock LLM and ensure /api/screen/ask request payload contains no phone numbers
    vi.stubEnv("LLM_PROVIDER", "anthropic");
    vi.stubEnv("LLM_API_KEY", "test-key");
    let capturedLlmBody = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
        capturedLlmBody = String(init?.body ?? "");
        return new Response(
          JSON.stringify({
            stop_reason: "end_turn",
            content: [
              {
                text: JSON.stringify({
                  reply_text: "Tap 'Pay' at the bottom.",
                  reply_lang: "en",
                  target_text: "Pay",
                  cannot_help: false,
                }),
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      })
    );

    const askRes = await postScreenAsk(
      makeReq("POST", `${ORIGIN}/api/screen/ask`, {
        question: "Where do I tap?",
        screenLines: [{ text: "Pay", zone: "bottom" }],
        lang: "en",
      })
    );
    expect(askRes.status).toBe(200);
    expect(capturedLlmBody).not.toContain("9876501234");
    expect(capturedLlmBody).not.toContain("9112233445");
  });
});
