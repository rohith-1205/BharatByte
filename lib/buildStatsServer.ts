/**
 * Server/Node-only reader & updater for public/build-stats.json.
 * Used by app/how-it-works/page.tsx, eval/run-eval.ts, and scripts/run-tests-with-stats.mjs.
 */
import fs from "node:fs";
import path from "node:path";
import type { BuildStats } from "@/lib/buildStats";

const EMPTY_BUILD_STATS: BuildStats = {
  checkedAt: "1970-01-01",
  eval: {
    commands: { hits: 0, total: 0 },
    guides: { hits: 0, total: 0 },
    safetyRecall: { hits: 0, total: 0 },
    falseAlarms: { hits: 0, total: 0 },
  },
  tests: {
    passed: 0,
    total: 0,
  },
};

export function getBuildStatsPath(): string {
  return path.resolve(process.cwd(), "public", "build-stats.json");
}

/** Reads public/build-stats.json from disk, returning null if missing or malformed. */
export function readBuildStats(statsPath = getBuildStatsPath()): BuildStats | null {
  try {
    if (!fs.existsSync(statsPath)) return null;
    const raw = fs.readFileSync(statsPath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<BuildStats>;
    if (!parsed || typeof parsed !== "object" || !parsed.eval || !parsed.tests) {
      return null;
    }
    return parsed as BuildStats;
  } catch {
    return null;
  }
}

/** Merges partial eval or test counts into public/build-stats.json and stamps today's date. */
export function mergeBuildStats(
  patch: Partial<BuildStats>,
  statsPath = getBuildStatsPath()
): BuildStats {
  const current = readBuildStats(statsPath) ?? EMPTY_BUILD_STATS;
  const next: BuildStats = {
    checkedAt: patch.checkedAt ?? new Date().toISOString().slice(0, 10),
    eval: patch.eval ? { ...current.eval, ...patch.eval } : current.eval,
    tests: patch.tests ? { ...current.tests, ...patch.tests } : current.tests,
  };
  fs.mkdirSync(path.dirname(statsPath), { recursive: true });
  fs.writeFileSync(statsPath, `${JSON.stringify(next, null, 2)}\n`, "utf-8");
  return next;
}
