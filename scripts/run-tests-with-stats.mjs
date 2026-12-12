/**
 * Runs Vitest and updates public/build-stats.json with real passed/total counts
 * when the full test suite runs (no individual file or filter arguments).
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const extraArgs = process.argv.slice(2);
const isFullRun = extraArgs.length === 0;
const reportPath = path.resolve(process.cwd(), ".vitest-report.json");
const statsPath = path.resolve(process.cwd(), "public", "build-stats.json");
const vitestEntry = path.resolve(process.cwd(), "node_modules", "vitest", "vitest.mjs");

const args = [vitestEntry, "run", ...extraArgs];
if (isFullRun) {
  args.push("--reporter=default", "--reporter=json", `--outputFile=${reportPath}`);
}

let exitCode = 1;
try {
  const res = spawnSync(process.execPath, args, { stdio: "inherit" });
  exitCode = res.status ?? 1;

  if (isFullRun && fs.existsSync(reportPath)) {
    const rawReport = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
    const passed = Number(rawReport.numPassedTests ?? 0);
    const total = Number(rawReport.numTotalTests ?? 0);
    if (total > 0) {
      let existing = {
        checkedAt: new Date().toISOString().slice(0, 10),
        eval: {
          commands: { hits: 0, total: 0 },
          guides: { hits: 0, total: 0 },
          safetyRecall: { hits: 0, total: 0 },
          falseAlarms: { hits: 0, total: 0 },
        },
        tests: { passed: 0, total: 0 },
      };
      try {
        if (fs.existsSync(statsPath)) {
          existing = {
            ...existing,
            ...JSON.parse(fs.readFileSync(statsPath, "utf-8")),
          };
        }
      } catch {
        // Keep defaults if existing stats file was malformed.
      }
      const next = {
        ...existing,
        checkedAt: new Date().toISOString().slice(0, 10),
        tests: { passed, total },
      };
      fs.mkdirSync(path.dirname(statsPath), { recursive: true });
      fs.writeFileSync(statsPath, `${JSON.stringify(next, null, 2)}\n`, "utf-8");
    }
  }
} finally {
  if (fs.existsSync(reportPath)) {
    try {
      fs.unlinkSync(reportPath);
    } catch {
      // Ignore cleanup errors.
    }
  }
}

process.exit(exitCode);
