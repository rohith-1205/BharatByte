/**
 * Tests for the database start-up guard: an up-to-date database skips the
 * migration lock, and a busy lock gives up after a bounded wait instead of
 * hanging every family request.
 */
import path from "node:path";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { describe, expect, it } from "vitest";
import { acquireLockWithin, migrationsAreApplied } from "@/lib/db/client";

describe("migrationsAreApplied", () => {
  const files = readMigrationFiles({
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  }).map((file) => file.folderMillis);
  const newest = Math.max(...files);

  it("is true when the newest recorded migration matches the newest file", () => {
    expect(migrationsAreApplied(newest, files)).toBe(true);
  });

  it("is false when a newer migration file has not been applied", () => {
    expect(migrationsAreApplied(newest - 1, files)).toBe(false);
  });

  it("is false for a brand-new database with no migrations table", () => {
    expect(migrationsAreApplied(null, files)).toBe(false);
  });
});

describe("acquireLockWithin", () => {
  it("returns true as soon as the lock is granted", async () => {
    let calls = 0;
    const granted = await acquireLockWithin(async () => ++calls === 3, 1000, 5);
    expect(granted).toBe(true);
    expect(calls).toBe(3);
  });

  it("gives up with false when the lock never frees, instead of waiting forever", async () => {
    const started = Date.now();
    const granted = await acquireLockWithin(async () => false, 60, 10);
    expect(granted).toBe(false);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
