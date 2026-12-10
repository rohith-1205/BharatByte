// @vitest-environment node
/**
 * Family login API tests on in-memory PGlite: signup, login, rate limits, sessions,
 * sliding expiry, logout(-all), device sign-out, old raw-key cookie migration, set-login,
 * change-password, recovery codes, password hashing, and "no secrets in logs or answers".
 */
import crypto from "node:crypto";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getAlerts } from "@/app/api/alerts/route";
import { POST as postAlertSeen } from "@/app/api/alerts/[id]/seen/route";
import { POST as postChangePassword } from "@/app/api/family/change-password/route";
import { DELETE as deleteContact, PATCH as patchContact } from "@/app/api/family/contacts/[id]/route";
import { GET as getContacts, POST as postContact } from "@/app/api/family/contacts/route";
import { DELETE as deleteElder, PATCH as patchElder } from "@/app/api/family/elders/[id]/route";
import { POST as revokeElder } from "@/app/api/family/elders/[id]/revoke/route";
import { POST as postElder } from "@/app/api/family/elders/route";
import { GET as getFamilyGuides } from "@/app/api/family/guides/route";
import { POST as postLogin } from "@/app/api/family/login/route";
import { POST as postLogoutAll } from "@/app/api/family/logout-all/route";
import { POST as postLogout } from "@/app/api/family/logout/route";
import { POST as postRecover } from "@/app/api/family/recover/route";
import { GET as getFamily } from "@/app/api/family/route";
import { DELETE as deleteSession } from "@/app/api/family/sessions/[id]/route";
import { GET as getSessions } from "@/app/api/family/sessions/route";
import { POST as postSetLogin } from "@/app/api/family/set-login/route";
import { POST as postSignup } from "@/app/api/family/signup/route";
import { POST as postPair } from "@/app/api/pair/route";
import { setTestDb } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { families, familySessions } from "@/lib/db/schema";
import { hashKey, newKey } from "@/lib/security/keys";
import {
  hashPassword,
  newRecoveryCode,
  passwordProblem,
  verifyPassword,
} from "@/lib/security/password";
import { deviceLabelFromUserAgent } from "@/lib/security/familySession";
import { clearRateLimits } from "@/lib/security/rateLimit";

const ORIGIN = "http://localhost:3000";
const CHROME_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const PASSWORD = "chai-and-dosa-2026";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

/** Builds a same-origin request, optionally with JSON body and the bb_family cookie. */
function req(
  url: string,
  method: Method,
  opts: { body?: unknown; cookie?: string; ip?: string } = {}
): Request {
  const headers: Record<string, string> = {
    Origin: ORIGIN,
    "User-Agent": CHROME_WINDOWS,
    "x-forwarded-for": opts.ip ?? "10.0.0.1",
  };
  if (method !== "GET") headers["Content-Type"] = "application/json";
  if (opts.cookie) headers.Cookie = `bb_family=${encodeURIComponent(opts.cookie)}`;
  return new Request(`${ORIGIN}${url}`, {
    method,
    headers,
    body: method === "GET" ? undefined : JSON.stringify(opts.body ?? {}),
  });
}

/** Reads the bb_family value from Set-Cookie ("" when the cookie was cleared). */
function cookieFrom(res: Response): string | null {
  const header = res.headers.get("set-cookie");
  const match = header?.match(/bb_family=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe("Family login API (PGlite)", () => {
  let pglite: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  const responseTexts: string[] = [];
  const logLines: string[] = [];

  /** Remembers every response body so the final test can scan for leaked secrets. */
  async function body<T = Record<string, unknown>>(res: Response): Promise<T> {
    const text = await res.clone().text();
    responseTexts.push(text);
    return JSON.parse(text) as T;
  }

  async function signup(email = "asha@example.com", familyName = "Asha's family") {
    const res = await postSignup(
      req("/api/family/signup", "POST", { body: { familyName, email, password: PASSWORD } })
    );
    const data = await body<{ family: { id: string }; recoveryCode: string }>(res);
    return { res, data, token: cookieFrom(res)! };
  }

  beforeEach(async () => {
    delete process.env.DATABASE_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    clearRateLimits();
    responseTexts.length = 0;
    logLines.length = 0;
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logLines.push(args.map(String).join(" "));
      });
    }
    pglite = new PGlite();
    db = drizzle(pglite, { schema });
    await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    setTestDb(db);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    setTestDb(null);
    await pglite.close();
    clearRateLimits();
  });

  it("password.ts: scrypt format, verify uses timingSafeEqual, rules and recovery codes", async () => {
    const hash = await hashPassword(PASSWORD);
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(Buffer.from(hash.split("$")[4], "base64")).toHaveLength(16);
    expect(Buffer.from(hash.split("$")[5], "base64")).toHaveLength(64);
    expect(await hashPassword(PASSWORD)).not.toBe(hash); // random salt

    const spy = vi.spyOn(crypto, "timingSafeEqual");
    expect(await verifyPassword(PASSWORD, hash)).toBe(true);
    expect(await verifyPassword("wrong-password-1", hash)).toBe(false);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(await verifyPassword(PASSWORD, "not-a-hash")).toBe(false);

    expect(passwordProblem("short", "a@b.co")).toMatch(/at least 8/);
    expect(passwordProblem("x".repeat(73), "a@b.co")).toMatch(/at most 72/);
    expect(passwordProblem("asha@example.com", "Asha@Example.com")).toMatch(/email/);
    expect(passwordProblem("password1", "a@b.co")).toMatch(/common/);
    expect(passwordProblem("Qwertyuiop", "a@b.co")).toMatch(/common/);
    expect(passwordProblem(PASSWORD, "a@b.co")).toBeNull();

    for (let i = 0; i < 20; i += 1) {
      expect(newRecoveryCode()).toMatch(/^[a-z]+-[a-z]+-[a-z]+-[a-z]+-[1-9]\d$/);
    }
    expect(deviceLabelFromUserAgent(CHROME_WINDOWS)).toBe("Chrome on Windows");
    expect(deviceLabelFromUserAgent("x".repeat(100))!.length).toBeLessThanOrEqual(40);
  });

  it("signup creates the family, a hashed session and a one-time recovery code; dashboard opens", async () => {
    const { res, data, token } = await signup("  Asha@Example.COM ");
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const setCookie = (res.headers.get("set-cookie") ?? "").toLowerCase();
    expect(setCookie).toContain("httponly");
    expect(setCookie).toContain("secure");
    expect(setCookie).toContain("samesite=lax");
    expect(setCookie).toContain("path=/");
    expect(setCookie).toContain(`max-age=${30 * 24 * 60 * 60}`);
    expect(data.recoveryCode).toMatch(/^([a-z]+-){4}\d{2}$/);

    const [row] = await db.select().from(families);
    expect(row.email).toBe("asha@example.com");
    expect(row.passwordHash).toMatch(/^scrypt\$/);
    expect(row.recoveryHash).toBe(hashKey(data.recoveryCode));
    expect(row.passwordUpdatedAt).not.toBeNull();

    const [session] = await db.select().from(familySessions);
    expect(session.tokenHash).toBe(hashKey(token));
    expect(session.deviceLabel).toBe("Chrome on Windows");
    const days = (session.expiresAt.getTime() - session.createdAt.getTime()) / 86_400_000;
    expect(Math.round(days)).toBe(30);

    const dash = await getFamily(req("/api/family", "GET", { cookie: token }));
    expect(dash.status).toBe(200);
    const dashData = await body<{ family: { name: string }; account: { hasLogin: boolean; email: string } }>(dash);
    expect(dashData.family.name).toBe("Asha's family");
    expect(dashData.account).toEqual({ email: "asha@example.com", hasLogin: true });
  });

  it("signup with a used email is 409 with a generic message; bad input is 400", async () => {
    await signup();
    const dup = await signup("ASHA@example.com", "Other family");
    expect(dup.res.status).toBe(409);
    const err = dup.data as unknown as { error: { code: string; message: string } };
    expect(err.error.code).toBe("conflict");
    expect(err.error.message).not.toMatch(/asha/i);

    const weak = await postSignup(
      req("/api/family/signup", "POST", {
        body: { familyName: "F", email: "b@example.com", password: "password" },
      })
    );
    expect(weak.status).toBe(400);
    const extra = await postSignup(
      req("/api/family/signup", "POST", {
        body: { familyName: "F", email: "b@example.com", password: PASSWORD, admin: true },
      })
    );
    expect(extra.status).toBe(400); // zod strict
  });

  it("login: right password signs in; wrong password and unknown email share one generic 401", async () => {
    await signup();
    const ok = await postLogin(
      req("/api/family/login", "POST", { body: { email: "ASHA@example.com ", password: PASSWORD } })
    );
    expect(ok.status).toBe(200);
    expect(cookieFrom(ok)).toBeTruthy();

    const wrongPw = await postLogin(
      req("/api/family/login", "POST", { body: { email: "asha@example.com", password: "nope-nope-nope" } })
    );
    const wrongEmail = await postLogin(
      req("/api/family/login", "POST", { body: { email: "who@example.com", password: PASSWORD } })
    );
    expect(wrongPw.status).toBe(401);
    expect(wrongEmail.status).toBe(401);
    const a = await body<{ error: { message: string } }>(wrongPw);
    const b = await body<{ error: { message: string } }>(wrongEmail);
    expect(a.error.message).toBe("Email or password is wrong");
    expect(b).toEqual(a);
    expect(cookieFrom(wrongPw)).toBeNull();
  });

  it("login is rate limited after 5 tries per email (any IP) and per IP (any email)", async () => {
    await signup();
    const tryLogin = (email: string, ip: string, password = "wrong-password") =>
      postLogin(req("/api/family/login", "POST", { ip, body: { email, password } }));

    for (let i = 0; i < 5; i += 1) {
      expect((await tryLogin("asha@example.com", `1.1.1.${i}`)).status).toBe(401);
    }
    const blocked = await tryLogin("asha@example.com", "9.9.9.9", PASSWORD);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();

    for (let i = 0; i < 5; i += 1) {
      expect((await tryLogin(`user${i}@example.com`, "2.2.2.2")).status).toBe(401);
    }
    expect((await tryLogin("fresh@example.com", "2.2.2.2")).status).toBe(429);
  });

  it("every family route returns 401 without a session, and 404 for another family's elder", async () => {
    const famA = await signup("a@example.com", "Family A");
    const famB = await signup("b@example.com", "Family B");
    const elderRes = await postElder(
      req("/api/family/elders", "POST", {
        cookie: famA.token,
        body: { displayName: "Amma", language: "ta" },
      })
    );
    const elderId = (await body<{ id: string }>(elderRes)).id;
    const fakeId = "00000000-0000-4000-8000-000000000000";

    const routes: Array<[string, (cookie?: string) => Promise<Response>]> = [
      ["GET /api/family", (c) => getFamily(req("/api/family", "GET", { cookie: c }))],
      ["GET /api/family/sessions", (c) => getSessions(req("/api/family/sessions", "GET", { cookie: c }))],
      ["DELETE /api/family/sessions/[id]", (c) => deleteSession(req(`/api/family/sessions/${fakeId}`, "DELETE", { cookie: c }), params(fakeId))],
      ["POST /api/family/logout", (c) => postLogout(req("/api/family/logout", "POST", { cookie: c }))],
      ["POST /api/family/logout-all", (c) => postLogoutAll(req("/api/family/logout-all", "POST", { cookie: c }))],
      ["POST /api/family/set-login", (c) => postSetLogin(req("/api/family/set-login", "POST", { cookie: c, body: { email: "z@example.com", password: PASSWORD } }))],
      ["POST /api/family/change-password", (c) => postChangePassword(req("/api/family/change-password", "POST", { cookie: c, body: { currentPassword: PASSWORD, newPassword: "new-pass-word-9" } }))],
      ["POST /api/family/elders", (c) => postElder(req("/api/family/elders", "POST", { cookie: c, body: { displayName: "Appa", language: "hi" } }))],
      ["PATCH /api/family/elders/[id]", (c) => patchElder(req(`/api/family/elders/${elderId}`, "PATCH", { cookie: c, body: { phone: null, phoneConsent: false } }), params(elderId))],
      ["DELETE /api/family/elders/[id]", (c) => deleteElder(req(`/api/family/elders/${elderId}`, "DELETE", { cookie: c }), params(elderId))],
      ["POST /api/family/elders/[id]/revoke", (c) => revokeElder(req(`/api/family/elders/${elderId}/revoke`, "POST", { cookie: c }), params(elderId))],
      ["GET /api/family/guides", (c) => getFamilyGuides(req(`/api/family/guides?elderId=${elderId}`, "GET", { cookie: c }))],
      ["GET /api/family/contacts", (c) => getContacts(req("/api/family/contacts", "GET", { cookie: c }))],
      ["POST /api/family/contacts", (c) => postContact(req("/api/family/contacts", "POST", { cookie: c, body: { name: "Ravi", phone: "+919876543210" } }))],
      ["PATCH /api/family/contacts/[id]", (c) => patchContact(req(`/api/family/contacts/${fakeId}`, "PATCH", { cookie: c, body: { name: "Ravi" } }), params(fakeId))],
      ["DELETE /api/family/contacts/[id]", (c) => deleteContact(req(`/api/family/contacts/${fakeId}`, "DELETE", { cookie: c }), params(fakeId))],
      ["POST /api/pair", (c) => postPair(req("/api/pair", "POST", { cookie: c, body: { elderId } }))],
      ["GET /api/alerts", (c) => getAlerts(req("/api/alerts", "GET", { cookie: c }))],
      ["POST /api/alerts/[id]/seen", (c) => postAlertSeen(req(`/api/alerts/${fakeId}/seen`, "POST", { cookie: c }), params(fakeId))],
    ];

    for (const [name, call] of routes) {
      const none = await call(undefined);
      expect(none.status, `${name} without cookie`).toBe(401);
      const junk = await call("not-a-real-session-token");
      expect(junk.status, `${name} with junk cookie`).toBe(401);
    }

    // Family B can never reach Family A's elder.
    const elderRoutes: Array<[string, () => Promise<Response>]> = [
      ["PATCH elder", () => patchElder(req(`/api/family/elders/${elderId}`, "PATCH", { cookie: famB.token, body: { phone: null, phoneConsent: false } }), params(elderId))],
      ["revoke elder", () => revokeElder(req(`/api/family/elders/${elderId}/revoke`, "POST", { cookie: famB.token }), params(elderId))],
      ["delete elder", () => deleteElder(req(`/api/family/elders/${elderId}`, "DELETE", { cookie: famB.token }), params(elderId))],
      ["elder guides", () => getFamilyGuides(req(`/api/family/guides?elderId=${elderId}`, "GET", { cookie: famB.token }))],
      ["pair elder", () => postPair(req("/api/pair", "POST", { cookie: famB.token, body: { elderId } }))],
    ];
    for (const [name, call] of elderRoutes) {
      expect((await call()).status, name).toBe(404);
    }
    // ...and Family A still has its elder.
    const dashA = await body<{ elders: unknown[] }>(
      await getFamily(req("/api/family", "GET", { cookie: famA.token }))
    );
    expect(dashA.elders).toHaveLength(1);
  });

  it("logout revokes this session and clears the cookie", async () => {
    const { token } = await signup();
    const res = await postLogout(req("/api/family/logout", "POST", { cookie: token }));
    expect(res.status).toBe(200);
    expect(cookieFrom(res)).toBe("");
    expect(res.headers.get("set-cookie")?.toLowerCase()).toContain("max-age=0");
    expect((await getFamily(req("/api/family", "GET", { cookie: token }))).status).toBe(401);
  });

  it("logout-all revokes the other devices (keepCurrent) or every device", async () => {
    const first = await signup();
    const login = () =>
      postLogin(req("/api/family/login", "POST", { body: { email: "asha@example.com", password: PASSWORD } }));
    const second = cookieFrom(await login())!;
    const third = cookieFrom(await login())!;

    const keep = await postLogoutAll(
      req("/api/family/logout-all", "POST", { cookie: first.token, body: { keepCurrent: true } })
    );
    expect((await body<{ revoked: number }>(keep)).revoked).toBe(2);
    expect((await getFamily(req("/api/family", "GET", { cookie: first.token }))).status).toBe(200);
    expect((await getFamily(req("/api/family", "GET", { cookie: second }))).status).toBe(401);
    expect((await getFamily(req("/api/family", "GET", { cookie: third }))).status).toBe(401);

    const all = await postLogoutAll(req("/api/family/logout-all", "POST", { cookie: first.token }));
    expect(all.status).toBe(200);
    expect(cookieFrom(all)).toBe("");
    expect((await getFamily(req("/api/family", "GET", { cookie: first.token }))).status).toBe(401);
  });

  it("devices list shows label/current, and a device can be signed out by id (own family only)", async () => {
    const first = await signup();
    const other = await signup("b@example.com", "B family");
    const secondRes = await postLogin(
      req("/api/family/login", "POST", { body: { email: "asha@example.com", password: PASSWORD } })
    );
    const second = cookieFrom(secondRes)!;

    const list = await body<{ sessions: Array<{ id: string; label: string; current: boolean }> }>(
      await getSessions(req("/api/family/sessions", "GET", { cookie: first.token }))
    );
    expect(list.sessions).toHaveLength(2);
    expect(list.sessions.filter((s) => s.current)).toHaveLength(1);
    expect(list.sessions.every((s) => s.label === "Chrome on Windows")).toBe(true);
    expect(JSON.stringify(list)).not.toContain(hashKey(first.token));

    const secondId = list.sessions.find((s) => !s.current)!.id;
    // Another family cannot sign out our device.
    expect(
      (await deleteSession(req(`/api/family/sessions/${secondId}`, "DELETE", { cookie: other.token }), params(secondId))).status
    ).toBe(404);
    const del = await deleteSession(
      req(`/api/family/sessions/${secondId}`, "DELETE", { cookie: first.token }),
      params(secondId)
    );
    expect(del.status).toBe(200);
    expect((await getFamily(req("/api/family", "GET", { cookie: second }))).status).toBe(401);
    expect((await getFamily(req("/api/family", "GET", { cookie: first.token }))).status).toBe(200);
  });

  it("an expired session is 401, and a session used after a day slides 30 days forward", async () => {
    const { token } = await signup();
    const tokenHash = hashKey(token);
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000);

    await db
      .update(familySessions)
      .set({ lastUsedAt: twoDaysAgo, expiresAt: new Date(Date.now() + 86_400_000) })
      .where(eq(familySessions.tokenHash, tokenHash));
    expect((await getContacts(req("/api/family/contacts", "GET", { cookie: token }))).status).toBe(200);
    const [slid] = await db.select().from(familySessions).where(eq(familySessions.tokenHash, tokenHash));
    expect(slid.lastUsedAt.getTime()).toBeGreaterThan(twoDaysAgo.getTime());
    expect(slid.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);

    // Used again within a day: no extra write.
    const beforeUse = slid.lastUsedAt.getTime();
    await getContacts(req("/api/family/contacts", "GET", { cookie: token }));
    const [same] = await db.select().from(familySessions).where(eq(familySessions.tokenHash, tokenHash));
    expect(same.lastUsedAt.getTime()).toBe(beforeUse);

    await db
      .update(familySessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(familySessions.tokenHash, tokenHash));
    expect((await getFamily(req("/api/family", "GET", { cookie: token }))).status).toBe(401);
    expect((await getContacts(req("/api/family/contacts", "GET", { cookie: token }))).status).toBe(401);
  });

  it("an old raw family-key cookie is swapped for a session once, then needs a login", async () => {
    const rawKey = newKey();
    const [old] = await db
      .insert(families)
      .values({ name: "Old family", keyHash: hashKey(rawKey) })
      .returning();

    // Only the dashboard's first call migrates; other routes refuse raw keys.
    expect((await getContacts(req("/api/family/contacts", "GET", { cookie: rawKey }))).status).toBe(401);

    const first = await getFamily(req("/api/family", "GET", { cookie: rawKey }));
    expect(first.status).toBe(200);
    const newToken = cookieFrom(first)!;
    expect(newToken).toBeTruthy();
    expect(newToken).not.toBe(rawKey);
    const data = await body<{ account: { hasLogin: boolean; email: string | null } }>(first);
    expect(data.account).toEqual({ email: null, hasLogin: false });

    const sessions = await db.select().from(familySessions).where(eq(familySessions.familyId, old.id));
    expect(sessions).toHaveLength(1);
    expect(sessions[0].tokenHash).toBe(hashKey(newToken));

    // The raw key works only once.
    expect((await getFamily(req("/api/family", "GET", { cookie: rawKey }))).status).toBe(401);
    expect((await getFamily(req("/api/family", "GET", { cookie: newToken }))).status).toBe(200);
    expect((await getContacts(req("/api/family/contacts", "GET", { cookie: newToken }))).status).toBe(200);
  });

  it("set-login works for old families, returns a recovery code once, then login works", async () => {
    const rawKey = newKey();
    await db.insert(families).values({ name: "Old family", keyHash: hashKey(rawKey) });
    const token = cookieFrom(await getFamily(req("/api/family", "GET", { cookie: rawKey })))!;

    const weak = await postSetLogin(
      req("/api/family/set-login", "POST", { cookie: token, body: { email: "old@example.com", password: "123456789" } })
    );
    expect(weak.status).toBe(400);

    const res = await postSetLogin(
      req("/api/family/set-login", "POST", { cookie: token, body: { email: "Old@Example.com", password: PASSWORD } })
    );
    expect(res.status).toBe(200);
    const data = await body<{ recoveryCode: string }>(res);
    expect(data.recoveryCode).toMatch(/^([a-z]+-){4}\d{2}$/);

    const again = await postSetLogin(
      req("/api/family/set-login", "POST", { cookie: token, body: { email: "x@example.com", password: PASSWORD } })
    );
    expect(again.status).toBe(409);

    const dash = await body<{ account: { hasLogin: boolean } }>(
      await getFamily(req("/api/family", "GET", { cookie: token }))
    );
    expect(dash.account.hasLogin).toBe(true);
    const login = await postLogin(
      req("/api/family/login", "POST", { body: { email: "old@example.com", password: PASSWORD } })
    );
    expect(login.status).toBe(200);
  });

  it("change-password checks the current password and signs out other devices", async () => {
    const first = await signup();
    const other = cookieFrom(
      await postLogin(req("/api/family/login", "POST", { body: { email: "asha@example.com", password: PASSWORD } }))
    )!;

    const wrong = await postChangePassword(
      req("/api/family/change-password", "POST", {
        cookie: first.token,
        body: { currentPassword: "not-my-password", newPassword: "new-pass-word-9" },
      })
    );
    expect(wrong.status).toBe(401);

    const ok = await postChangePassword(
      req("/api/family/change-password", "POST", {
        cookie: first.token,
        body: { currentPassword: PASSWORD, newPassword: "new-pass-word-9" },
      })
    );
    expect(ok.status).toBe(200);
    expect((await getFamily(req("/api/family", "GET", { cookie: first.token }))).status).toBe(200);
    expect((await getFamily(req("/api/family", "GET", { cookie: other }))).status).toBe(401);

    const oldLogin = await postLogin(
      req("/api/family/login", "POST", { body: { email: "asha@example.com", password: PASSWORD } })
    );
    expect(oldLogin.status).toBe(401);
    const newLogin = await postLogin(
      req("/api/family/login", "POST", { body: { email: "asha@example.com", password: "new-pass-word-9" } })
    );
    expect(newLogin.status).toBe(200);
  });

  it("recover: right code resets the password, revokes all sessions and returns a new code; wrong and old codes fail", async () => {
    const { token, data } = await signup();
    const oldCode = data.recoveryCode;
    const recover = (code: string, newPassword = "fresh-start-77", ip = "10.0.0.1") =>
      postRecover(
        req("/api/family/recover", "POST", {
          ip,
          body: { email: "asha@example.com", recoveryCode: code, newPassword },
        })
      );

    const wrong = await recover("mango-river-lamp-tiger-42");
    expect(wrong.status).toBe(401);
    expect((await body<{ error: { message: string } }>(wrong)).error.message).toBe(
      "Email or recovery code is wrong"
    );

    // Typed with spaces and capitals still matches.
    const ok = await recover(`  ${oldCode.toUpperCase().replace(/-/g, " ")} `);
    expect(ok.status).toBe(200);
    const okData = await body<{ recoveryCode: string }>(ok);
    expect(okData.recoveryCode).not.toBe(oldCode);
    const newSession = cookieFrom(ok)!;

    expect((await getFamily(req("/api/family", "GET", { cookie: token }))).status).toBe(401);
    expect((await getFamily(req("/api/family", "GET", { cookie: newSession }))).status).toBe(200);
    expect(
      (await postLogin(req("/api/family/login", "POST", { body: { email: "asha@example.com", password: PASSWORD } }))).status
    ).toBe(401);
    expect(
      (await postLogin(req("/api/family/login", "POST", { body: { email: "asha@example.com", password: "fresh-start-77" } }))).status
    ).toBe(200);

    // The old code no longer works; the new one does.
    expect((await recover(oldCode, "another-pass-88")).status).toBe(401);
    expect((await recover(okData.recoveryCode, "another-pass-88")).status).toBe(200);
  });

  it("recover is rate limited like login (5 per 15 minutes per email)", async () => {
    const { data } = await signup();
    for (let i = 0; i < 5; i += 1) {
      const res = await postRecover(
        req("/api/family/recover", "POST", {
          ip: `3.3.3.${i}`,
          body: { email: "asha@example.com", recoveryCode: "wrong-code-here-x-11", newPassword: "fresh-start-77" },
        })
      );
      expect(res.status).toBe(401);
    }
    const blocked = await postRecover(
      req("/api/family/recover", "POST", {
        ip: "4.4.4.4",
        body: { email: "asha@example.com", recoveryCode: data.recoveryCode, newPassword: "fresh-start-77" },
      })
    );
    expect(blocked.status).toBe(429);
  });

  it("no password or session token ever appears in logs or responses (only the one-time recovery code)", async () => {
    const { token, data } = await signup();
    const login = await postLogin(
      req("/api/family/login", "POST", { body: { email: "asha@example.com", password: PASSWORD } })
    );
    const loginToken = cookieFrom(login)!;
    await body(login);
    await postLogin(req("/api/family/login", "POST", { body: { email: "asha@example.com", password: "wrong-wrong-1" } })).then(body);
    await getFamily(req("/api/family", "GET", { cookie: token })).then(body);
    await getSessions(req("/api/family/sessions", "GET", { cookie: token })).then(body);
    await postChangePassword(
      req("/api/family/change-password", "POST", {
        cookie: token,
        body: { currentPassword: PASSWORD, newPassword: "new-pass-word-9" },
      })
    ).then(body);
    const recovered = await postRecover(
      req("/api/family/recover", "POST", {
        body: { email: "asha@example.com", recoveryCode: data.recoveryCode, newPassword: "fresh-start-77" },
      })
    );
    const recoveredData = await body<{ recoveryCode: string }>(recovered);
    const recoveredToken = cookieFrom(recovered)!;

    const secrets = [
      PASSWORD,
      "new-pass-word-9",
      "fresh-start-77",
      "wrong-wrong-1",
      token,
      loginToken,
      recoveredToken,
      hashKey(token),
    ];
    const everything = [...responseTexts, ...logLines].join("\n");
    for (const secret of secrets) {
      expect(everything).not.toContain(secret);
    }
    // The recovery code appears only in the single response that issued it.
    expect(responseTexts.filter((t) => t.includes(data.recoveryCode))).toHaveLength(1);
    expect(responseTexts.filter((t) => t.includes(recoveredData.recoveryCode))).toHaveLength(1);
    expect(logLines.join("\n")).not.toContain(data.recoveryCode);
  });
});
