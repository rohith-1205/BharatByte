/**
 * Database client loader supporting postgres-js in production/Docker and an
 * injectable PGlite client in tests. On first access it checks whether every SQL
 * migration is already applied; only when one is missing does it take a Postgres
 * advisory lock (waiting at most 15 seconds) and migrate, so a stuck lock can
 * never hang the family pages.
 */
import path from "node:path";
import { sql } from "drizzle-orm";
import {
  drizzle,
  type PostgresJsDatabase,
} from "drizzle-orm/postgres-js";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres, { type Sql } from "postgres";
import * as schema from "@/lib/db/schema";

export type AppDb = PostgresJsDatabase<typeof schema>;

// Fixed integer key for Postgres session advisory locking during migrations.
const MIGRATION_LOCK_KEY = 824_190_513;
/** Longest we wait for another server to finish migrating before giving up. */
export const MIGRATION_LOCK_WAIT_MS = 15_000;
/** How often we ask again for the migration lock while waiting. */
const LOCK_POLL_MS = 500;

let testDbOverride: AppDb | null = null;
let cachedPool: Sql | null = null;
let cachedDb: AppDb | null = null;
let cachedUrl: string | null = null;
let migrationPromise: Promise<void> | null = null;

function getMigrationsFolder(): string {
  return path.join(process.cwd(), "drizzle");
}

/**
 * Injects (or clears) a test database instance such as a PGlite-backed Drizzle client.
 */
export function setTestDb(db: unknown | null): void {
  testDbOverride = (db as AppDb | null) ?? null;
}

/**
 * True when the newest migration recorded in the database is at least as new as
 * the newest migration file. Drizzle applies a file only when it is newer than the
 * last recorded one, so in that case there is nothing to do.
 */
export function migrationsAreApplied(
  lastAppliedMillis: number | null,
  fileMillis: number[]
): boolean {
  if (fileMillis.length === 0) return true;
  if (lastAppliedMillis === null) return false;
  return lastAppliedMillis >= Math.max(...fileMillis);
}

/**
 * Asks for a lock with `tryLock` until it is granted or `waitMs` has passed.
 * Returns false instead of waiting forever (a plain pg_advisory_lock would).
 */
export async function acquireLockWithin(
  tryLock: () => Promise<boolean>,
  waitMs: number,
  pollMs: number = LOCK_POLL_MS
): Promise<boolean> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    if (await tryLock()) return true;
    if (Date.now() + pollMs > deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

/** Newest applied migration time, or null when the migrations table does not exist yet. */
async function lastAppliedMigrationMillis(db: Sql): Promise<number | null> {
  try {
    const rows = await db<{ created_at: string | number }[]>`
      SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1`;
    return rows.length > 0 ? Number(rows[0].created_at) : null;
  } catch {
    return null; // e.g. a brand-new database with no migrations table
  }
}

/**
 * Runs Drizzle migrations against a single dedicated connection. If every
 * migration is already applied it returns at once without locking. Otherwise it
 * takes a Postgres advisory lock so concurrent servers never race, and fails with
 * a clear error (instead of hanging every request) when the lock is not free
 * within MIGRATION_LOCK_WAIT_MS.
 */
export async function runMigrationsWithLock(
  connectionString: string,
  lockWaitMs: number = MIGRATION_LOCK_WAIT_MS
): Promise<void> {
  const lockSql = postgres(connectionString, { max: 1, connect_timeout: 5 });
  const migDb = drizzle(lockSql, { schema });

  try {
    const fileMillis = readMigrationFiles({
      migrationsFolder: getMigrationsFolder(),
    }).map((file) => file.folderMillis);
    if (migrationsAreApplied(await lastAppliedMigrationMillis(lockSql), fileMillis)) {
      return;
    }

    const locked = await acquireLockWithin(async () => {
      const [row] = await lockSql<{ locked: boolean }[]>`
        SELECT pg_try_advisory_lock(${MIGRATION_LOCK_KEY}) AS locked`;
      return row?.locked === true;
    }, lockWaitMs);
    if (!locked) {
      throw new Error(
        "Database migration lock is busy. Another server may be migrating, or a pooled " +
          "connection (for example a Neon \"-pooler\" URL) kept the lock; use a direct connection URL."
      );
    }

    try {
      await migrate(migDb, { migrationsFolder: getMigrationsFolder() });
    } finally {
      await lockSql`SELECT pg_advisory_unlock(${MIGRATION_LOCK_KEY})`.catch(
        () => {}
      );
    }
  } finally {
    await lockSql.end({ timeout: 2 }).catch(() => {});
  }
}

/**
 * Returns a Drizzle client when DATABASE_URL is set (or a test DB is injected),
 * otherwise null. Automatically runs migrations once on first use.
 */
export async function getDb(): Promise<AppDb | null> {
  if (testDbOverride) {
    return testDbOverride;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    return null;
  }

  if (!cachedDb || cachedUrl !== databaseUrl) {
    if (cachedPool) {
      await cachedPool.end({ timeout: 1 }).catch(() => {});
    }
    cachedUrl = databaseUrl;
    cachedPool = postgres(databaseUrl, { max: 5, connect_timeout: 5 });
    cachedDb = drizzle(cachedPool, { schema });
    migrationPromise = null;
  }

  if (!migrationPromise) {
    migrationPromise = runMigrationsWithLock(databaseUrl).catch((err) => {
      migrationPromise = null;
      throw err;
    });
  }

  await migrationPromise;
  return cachedDb;
}

function logDbHealthError(err: unknown, connectionString?: string): void {
  const code =
    typeof (err as { code?: unknown })?.code === "string"
      ? (err as { code: string }).code
      : "UNKNOWN";
  let message =
    err instanceof Error ? err.message : String(err ?? "Database check failed");

  // Strip connection URLs, hostnames, users, and passwords before logging.
  message = message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted-url]");
  if (connectionString) {
    try {
      const parsed = new URL(connectionString);
      for (const secret of [
        parsed.username,
        parsed.password,
        parsed.hostname,
        parsed.host,
      ]) {
        if (secret) {
          message = message.split(secret).join("[redacted]");
        }
      }
    } catch {
      // Ignore malformed URL during redaction.
    }
  }

  console.error(`[health] db check failed (${code}): ${message.slice(0, 160)}`);
}

/**
 * Checks database connectivity using SELECT 1 with a 6-second timeout.
 * Returns "not_configured" when DATABASE_URL is unset and no test DB is active.
 */
export async function checkDbHealth(
  timeoutMs: number = 6000
): Promise<"ok" | "down" | "not_configured"> {
  if (testDbOverride) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        testDbOverride.execute(sql`SELECT 1`),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error("DB timeout")), timeoutMs);
        }),
      ]);
      return "ok";
    } catch (err) {
      logDbHealthError(err);
      return "down";
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    return "not_configured";
  }

  const probeSql = postgres(databaseUrl, { max: 1, connect_timeout: 6 });
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([
      probeSql`SELECT 1`,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("DB timeout")), timeoutMs);
      }),
    ]);
    return "ok";
  } catch (err) {
    logDbHealthError(err, databaseUrl);
    return "down";
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    await probeSql.end({ timeout: 1 }).catch(() => {});
  }
}
