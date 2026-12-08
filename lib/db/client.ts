/**
 * Database client loader supporting postgres-js in production/Docker and an
 * injectable PGlite client in tests. Runs SQL migrations once under a Postgres
 * advisory lock on first access when DATABASE_URL is configured.
 */
import path from "node:path";
import { sql } from "drizzle-orm";
import {
  drizzle,
  type PostgresJsDatabase,
} from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres, { type Sql } from "postgres";
import * as schema from "@/lib/db/schema";

export type AppDb = PostgresJsDatabase<typeof schema>;

// Fixed integer key for Postgres session advisory locking during migrations.
const MIGRATION_LOCK_KEY = 824_190_513;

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
 * Runs Drizzle migrations against a single dedicated connection holding a
 * Postgres advisory lock so concurrent server instances never race.
 */
export async function runMigrationsWithLock(
  connectionString: string
): Promise<void> {
  const lockSql = postgres(connectionString, { max: 1, connect_timeout: 5 });
  const migDb = drizzle(lockSql, { schema });

  try {
    await lockSql`SELECT pg_advisory_lock(${MIGRATION_LOCK_KEY})`;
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

/**
 * Checks database connectivity using SELECT 1 with a 2-second timeout.
 * Returns "not_configured" when DATABASE_URL is unset and no test DB is active.
 */
export async function checkDbHealth(
  timeoutMs: number = 2000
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
    } catch {
      return "down";
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    return "not_configured";
  }

  const probeSql = postgres(databaseUrl, { max: 1, connect_timeout: 2 });
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([
      probeSql`SELECT 1`,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("DB timeout")), timeoutMs);
      }),
    ]);
    return "ok";
  } catch {
    return "down";
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    await probeSql.end({ timeout: 1 }).catch(() => {});
  }
}
