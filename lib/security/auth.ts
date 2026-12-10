/**
 * Session cookie authentication lookups for families (bb_family) and paired elder phones (bb_elder).
 * Always hashes incoming cookie tokens before querying and verifies hashes with safeEqual.
 */
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { getDb, type AppDb } from "@/lib/db/client";
import { elders, families, type ElderRow, type FamilyRow } from "@/lib/db/schema";
import {
  ELDER_COOKIE_NAME,
  FAMILY_COOKIE_NAME,
  readCookie,
} from "@/lib/security/cookies";
import { hashKey, safeEqual } from "@/lib/security/keys";

/** Looks up the authenticated family from the bb_family HttpOnly cookie. */
export async function getFamily(
  request: Request,
  dbOverride?: AppDb
): Promise<FamilyRow | null> {
  const rawToken = readCookie(request, FAMILY_COOKIE_NAME);
  if (!rawToken) return null;

  const db = dbOverride ?? (await getDb());
  if (!db) return null;

  const expectedHash = hashKey(rawToken);
  const rows = await db
    .select()
    .from(families)
    .where(eq(families.keyHash, expectedHash))
    .limit(1);

  const family = rows[0];
  if (!family || !safeEqual(family.keyHash, expectedHash)) {
    return null;
  }

  return family;
}

/**
 * Looks up the authenticated elder phone and its family from the bb_elder cookie.
 * Any elder with revoked_at set or without device_key_hash counts as not signed in.
 */
export async function getElder(
  request: Request,
  dbOverride?: AppDb
): Promise<{ elder: ElderRow; family: FamilyRow } | null> {
  const rawToken = readCookie(request, ELDER_COOKIE_NAME);
  if (!rawToken) return null;

  const db = dbOverride ?? (await getDb());
  if (!db) return null;

  const expectedHash = hashKey(rawToken);
  const rows = await db
    .select({
      elder: elders,
      family: families,
    })
    .from(elders)
    .innerJoin(families, eq(elders.familyId, families.id))
    .where(
      and(
        eq(elders.deviceKeyHash, expectedHash),
        isNotNull(elders.deviceKeyHash),
        isNull(elders.revokedAt)
      )
    )
    .limit(1);

  const row = rows[0];
  if (
    !row ||
    !row.elder.deviceKeyHash ||
    row.elder.revokedAt !== null ||
    !safeEqual(row.elder.deviceKeyHash, expectedHash)
  ) {
    return null;
  }

  return row;
}

const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;

/**
 * Records elder phone activity at most once every 5 minutes so read endpoints
 * avoid hammering Postgres while keeping family "Last used" accurate.
 */
export async function touchElderLastSeen(
  db: AppDb,
  elder: Pick<ElderRow, "id" | "lastSeenAt">,
  now: Date = new Date()
): Promise<void> {
  if (
    elder.lastSeenAt !== null &&
    now.getTime() - elder.lastSeenAt.getTime() < LAST_SEEN_THROTTLE_MS
  ) {
    return;
  }

  await db
    .update(elders)
    .set({ lastSeenAt: now })
    .where(eq(elders.id, elder.id));
}
