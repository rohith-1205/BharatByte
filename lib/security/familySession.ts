/**
 * Family login sessions: the bb_family cookie holds a random 256-bit session token and
 * only its SHA-256 lives in family_sessions. requireFamilySession() is the one check
 * every family API route uses. Sessions last 30 days and slide forward when used.
 */
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import type { NextResponse } from "next/server";
import type { AppDb } from "@/lib/db/client";
import {
  familySessions,
  families,
  type FamilyRow,
  type FamilySessionRow,
} from "@/lib/db/schema";
import type { ApiError } from "@/lib/contracts/errors";
import { FAMILY_COOKIE_NAME, readCookie } from "@/lib/security/cookies";
import { apiError } from "@/lib/security/http";
import { hashKey, newKey, safeEqual } from "@/lib/security/keys";

const DAY_MS = 24 * 60 * 60 * 1000;
export const SESSION_LIFETIME_MS = 30 * DAY_MS;
// Only write "still in use" to the database once a day per session.
const SLIDE_AFTER_MS = DAY_MS;

export type FamilyAuth =
  | {
      ok: true;
      family: FamilyRow;
      session: FamilySessionRow;
      /** Set only when an old raw-key cookie was swapped for a new session token. */
      newToken: string | null;
    }
  | { ok: false; response: NextResponse<ApiError> };

/** Turns a browser user agent into a short label such as "Chrome on Windows". */
export function deviceLabelFromUserAgent(userAgent: string | null): string | null {
  if (!userAgent) return null;
  const ua = userAgent;

  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Chrome\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Browser";

  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone/.test(ua)
        ? "iPhone"
        : /iPad/.test(ua)
          ? "iPad"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : null;

  const label = os ? `${browser} on ${os}` : browser;
  return label.slice(0, 40);
}

/** Creates a new 30-day session for a family and returns the raw token for the cookie. */
export async function createFamilySession(
  db: AppDb,
  familyId: string,
  request: Request,
  now: Date = new Date()
): Promise<{ token: string; session: FamilySessionRow }> {
  const token = newKey(); // 32 random bytes = 256 bits
  const [session] = await db
    .insert(familySessions)
    .values({
      familyId,
      tokenHash: hashKey(token),
      createdAt: now,
      lastUsedAt: now,
      expiresAt: new Date(now.getTime() + SESSION_LIFETIME_MS),
      deviceLabel: deviceLabelFromUserAgent(request.headers.get("user-agent")),
    })
    .returning();
  return { token, session };
}

/** Finds a live (not revoked, not expired) session by raw cookie token. */
async function findLiveSession(
  db: AppDb,
  token: string,
  now: Date
): Promise<{ family: FamilyRow; session: FamilySessionRow } | null> {
  const tokenHash = hashKey(token);
  const rows = await db
    .select({ session: familySessions, family: families })
    .from(familySessions)
    .innerJoin(families, eq(familySessions.familyId, families.id))
    .where(
      and(
        eq(familySessions.tokenHash, tokenHash),
        isNull(familySessions.revokedAt),
        gt(familySessions.expiresAt, now)
      )
    )
    .limit(1);

  const row = rows[0];
  if (!row || !safeEqual(row.session.tokenHash, tokenHash)) return null;
  return row;
}

/** Pushes expiry 30 days ahead when the session was last marked used over a day ago. */
async function slideSession(
  db: AppDb,
  session: FamilySessionRow,
  now: Date
): Promise<FamilySessionRow> {
  if (now.getTime() - session.lastUsedAt.getTime() < SLIDE_AFTER_MS) {
    return session;
  }
  const [updated] = await db
    .update(familySessions)
    .set({
      lastUsedAt: now,
      expiresAt: new Date(now.getTime() + SESSION_LIFETIME_MS),
    })
    .where(eq(familySessions.id, session.id))
    .returning();
  return updated ?? session;
}

/**
 * Old families had their raw family key in the cookie. Accept it ONCE: rotate the
 * stored key so it never works again, and hand back a fresh session token instead.
 */
async function migrateLegacyKey(
  db: AppDb,
  rawKey: string,
  request: Request,
  now: Date
): Promise<{ family: FamilyRow; session: FamilySessionRow; token: string } | null> {
  const keyHash = hashKey(rawKey);
  const rows = await db
    .select()
    .from(families)
    .where(eq(families.keyHash, keyHash))
    .limit(1);
  const family = rows[0];
  if (!family || !safeEqual(family.keyHash, keyHash)) return null;

  // Swap the key for a random unknown one, but only if nobody else did it first.
  const rotated = await db
    .update(families)
    .set({ keyHash: hashKey(newKey()) })
    .where(and(eq(families.id, family.id), eq(families.keyHash, keyHash)))
    .returning({ id: families.id });
  if (rotated.length === 0) return null;

  const { token, session } = await createFamilySession(db, family.id, request, now);
  return { family, session, token };
}

const unauthorized = () =>
  apiError("unauthorized", "Please log in to your family account.", 401);

/**
 * The one session check for family routes. Revoked, expired or missing sessions get 401.
 * With allowLegacyKey (only GET /api/family, the dashboard's first call) an old raw
 * family key cookie is swapped for a session once; the caller must set newToken as the cookie.
 */
export async function requireFamilySession(
  request: Request,
  db: AppDb,
  options: { allowLegacyKey?: boolean; now?: Date } = {}
): Promise<FamilyAuth> {
  const now = options.now ?? new Date();
  const token = readCookie(request, FAMILY_COOKIE_NAME);
  if (!token) return { ok: false, response: unauthorized() };

  const live = await findLiveSession(db, token, now);
  if (live) {
    const session = await slideSession(db, live.session, now);
    return { ok: true, family: live.family, session, newToken: null };
  }

  if (options.allowLegacyKey) {
    const migrated = await migrateLegacyKey(db, token, request, now);
    if (migrated) {
      return {
        ok: true,
        family: migrated.family,
        session: migrated.session,
        newToken: migrated.token,
      };
    }
  }

  return { ok: false, response: unauthorized() };
}

/** Marks one session revoked. */
export async function revokeSession(db: AppDb, sessionId: string): Promise<void> {
  await db
    .update(familySessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(familySessions.id, sessionId), isNull(familySessions.revokedAt)));
}

/** Revokes every live session of a family, optionally keeping one (the current device). */
export async function revokeFamilySessions(
  db: AppDb,
  familyId: string,
  keepSessionId?: string
): Promise<number> {
  const conditions = [
    eq(familySessions.familyId, familyId),
    isNull(familySessions.revokedAt),
  ];
  if (keepSessionId) conditions.push(ne(familySessions.id, keepSessionId));

  const revoked = await db
    .update(familySessions)
    .set({ revokedAt: new Date() })
    .where(and(...conditions))
    .returning({ id: familySessions.id });
  return revoked.length;
}
