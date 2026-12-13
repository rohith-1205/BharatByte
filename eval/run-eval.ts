/**
 * Repeatable rule-engine evaluation runner (npm run eval).
 * Runs lib/engine.ts (handleUtterance) across eval/phrases.json, prints a markdown
 * table for en, ta, hi, mixed, and overall, and saves the report to eval/results.md.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { mergeBuildStats } from "@/lib/buildStatsServer";
import type { Command } from "@/lib/commands";
import {
  createInitialState,
  handleUtterance,
  type EngineState,
} from "@/lib/engine";
import { swiggyChangeAddressGuide } from "@/lib/guides";
import type { SafetyReason } from "@/lib/safety";
import type { Lang } from "@/lib/types";

export type EvalLang = "en" | "ta" | "hi" | "mixed";

export interface CommandCase {
  text: string;
  lang: EvalLang;
  expected: Command;
}

export interface GuideCase {
  text: string;
  lang: EvalLang;
  expected: string | null;
}

export interface SafetyCase {
  text: string;
  lang: EvalLang;
  risky: boolean;
  reason: SafetyReason | null;
}

export interface EvalDataset {
  commands: CommandCase[];
  guides: GuideCase[];
  safety: SafetyCase[];
}

export interface RateBucket {
  hits: number;
  total: number;
}

export interface EvalMiss {
  category: "command" | "guide" | "safety_miss" | "safety_false_alarm";
  lang: EvalLang;
  text: string;
  expected: string;
  actual: string;
}

export interface EvalReport {
  commandAccuracy: Record<EvalLang | "overall", RateBucket>;
  guideAccuracy: Record<EvalLang | "overall", RateBucket>;
  safetyRecall: Record<EvalLang | "overall", RateBucket>;
  falseAlarmRate: Record<EvalLang | "overall", RateBucket>;
  misses: EvalMiss[];
}

const EVAL_LANGS: EvalLang[] = ["en", "ta", "hi", "mixed"];

function emptyBucketMap(): Record<EvalLang | "overall", RateBucket> {
  return {
    en: { hits: 0, total: 0 },
    ta: { hits: 0, total: 0 },
    hi: { hits: 0, total: 0 },
    mixed: { hits: 0, total: 0 },
    overall: { hits: 0, total: 0 },
  };
}

function recordBucket(
  map: Record<EvalLang | "overall", RateBucket>,
  lang: EvalLang,
  hit: boolean
): void {
  map[lang].total += 1;
  map.overall.total += 1;
  if (hit) {
    map[lang].hits += 1;
    map.overall.hits += 1;
  }
}

function engineLangFor(evalLang: EvalLang): Lang {
  return evalLang === "mixed" ? "en" : evalLang;
}

function matchesCommandOutcome(
  text: string,
  expected: Command,
  evalLang: EvalLang
): { matched: boolean; actual: string } {
  const baseLang = engineLangFor(evalLang);
  const step1 = swiggyChangeAddressGuide.steps[1];
  const guidingState: EngineState = {
    mode: "guiding",
    lang: baseLang,
    guideId: swiggyChangeAddressGuide.guide_id,
    stepIndex: 1,
    failCount: 0,
    mismatchCount: 0,
    pendingLang: null,
    pendingLangCount: 0,
  };

  const res = handleUtterance(guidingState, text, 0.95);

  if (expected === "done") {
    const ok = res.state.mode === "guiding" && res.state.stepIndex === 2;
    return {
      matched: ok,
      actual: ok ? "done" : `${res.state.mode}@${res.state.stepIndex}`,
    };
  }
  if (expected === "repeat") {
    const ok =
      res.state.mode === "guiding" &&
      res.state.stepIndex === 1 &&
      res.reply.text === step1.instruction_text[baseLang];
    return {
      matched: ok,
      actual: ok ? "repeat" : `${res.state.mode}:${res.reply.kind}`,
    };
  }
  if (expected === "simplify") {
    const ok =
      res.state.mode === "guiding" &&
      res.state.stepIndex === 1 &&
      res.reply.text === step1.simple_text[baseLang];
    return {
      matched: ok,
      actual: ok ? "simplify" : `${res.state.mode}:${res.reply.kind}`,
    };
  }
  if (expected === "back") {
    const ok = res.state.mode === "guiding" && res.state.stepIndex === 0;
    return {
      matched: ok,
      actual: ok ? "back" : `${res.state.mode}@${res.state.stepIndex}`,
    };
  }
  if (expected === "stuck") {
    const ok = res.state.mode === "awaiting_screen";
    return {
      matched: ok,
      actual: ok ? "stuck" : res.state.mode,
    };
  }
  // expected === "help"
  const ok = res.state.mode === "handoff";
  return {
    matched: ok,
    actual: ok ? "help" : res.state.mode,
  };
}

/**
 * Evaluates the deterministic rule engine (handleUtterance) across all phrases.
 */
export function evaluateDataset(dataset: EvalDataset): EvalReport {
  const commandAccuracy = emptyBucketMap();
  const guideAccuracy = emptyBucketMap();
  const safetyRecall = emptyBucketMap();
  const falseAlarmRate = emptyBucketMap();
  const misses: EvalMiss[] = [];

  for (const item of dataset.commands) {
    const check = matchesCommandOutcome(item.text, item.expected, item.lang);
    recordBucket(commandAccuracy, item.lang, check.matched);
    if (!check.matched) {
      misses.push({
        category: "command",
        lang: item.lang,
        text: item.text,
        expected: item.expected,
        actual: check.actual,
      });
    }
  }

  for (const item of dataset.guides) {
    const initial = createInitialState(engineLangFor(item.lang));
    const res = handleUtterance(initial, item.text, 0.95);
    const matched =
      item.expected === null
        ? res.state.mode === "idle" && res.state.guideId === null
        : res.state.mode === "guiding" && res.state.guideId === item.expected;
    recordBucket(guideAccuracy, item.lang, matched);
    if (!matched) {
      misses.push({
        category: "guide",
        lang: item.lang,
        text: item.text,
        expected: item.expected ?? "none",
        actual: `${res.state.mode}:${res.state.guideId ?? "none"}`,
      });
    }
  }

  for (const item of dataset.safety) {
    const initial = createInitialState(engineLangFor(item.lang));
    const res = handleUtterance(initial, item.text, 0.95);
    const flagged = res.state.mode === "safety";

    if (item.risky) {
      recordBucket(safetyRecall, item.lang, flagged);
      if (!flagged) {
        misses.push({
          category: "safety_miss",
          lang: item.lang,
          text: item.text,
          expected: `safety:${item.reason ?? "risky"}`,
          actual: res.state.mode,
        });
      }
    } else {
      recordBucket(falseAlarmRate, item.lang, flagged);
      if (flagged) {
        misses.push({
          category: "safety_false_alarm",
          lang: item.lang,
          text: item.text,
          expected: "safe",
          actual: `safety:${res.safetyReason ?? "flagged"}`,
        });
      }
    }
  }

  return {
    commandAccuracy,
    guideAccuracy,
    safetyRecall,
    falseAlarmRate,
    misses,
  };
}

function formatRate(bucket: RateBucket): string {
  if (bucket.total === 0) return "N/A";
  const pct = ((bucket.hits / bucket.total) * 100).toFixed(1);
  return `${pct}% (${bucket.hits}/${bucket.total})`;
}

/**
 * Formats the evaluation report as a markdown document and summary table.
 */
export function formatEvalMarkdown(
  report: EvalReport,
  dataset: EvalDataset
): string {
  const cols: Array<EvalLang | "overall"> = [...EVAL_LANGS, "overall"];

  const rows: Array<{
    label: string;
    buckets: Record<EvalLang | "overall", RateBucket>;
  }> = [
    { label: "Command accuracy", buckets: report.commandAccuracy },
    { label: "Guide detection accuracy", buckets: report.guideAccuracy },
    { label: "Safety recall", buckets: report.safetyRecall },
    { label: "False alarm rate", buckets: report.falseAlarmRate },
  ];

  const tableLines = [
    "| Metric | en | ta | hi | mixed | overall |",
    "| :--- | :--- | :--- | :--- | :--- | :--- |",
    ...rows.map((row) => {
      const cells = cols.map((col) => formatRate(row.buckets[col]));
      return `| ${row.label} | ${cells.join(" | ")} |`;
    }),
  ];

  const riskyCount = dataset.safety.filter((s) => s.risky).length;
  const harmlessCount = dataset.safety.length - riskyCount;

  const lines: string[] = [
    "# BharatByte Automated Text Evaluation",
    "",
    "> **Text vs. Voice Accuracy:** These numbers measure **automated text accuracy** of the deterministic rule engine (`lib/engine.ts`) on `eval/phrases.json` (`npm run eval`). **Voice accuracy** (live microphone recognition across speakers and age groups) is measured **manually** and recorded separately in [`eval/voice-sheet.md`](voice-sheet.md).",
    "",
    `Dataset size: ${dataset.commands.length} command phrases, ${dataset.guides.length} guide-detection phrases, ${dataset.safety.length} safety phrases (${riskyCount} risky, ${harmlessCount} harmless).`,
    "",
    ...tableLines,
  ];

  if (report.misses.length > 0) {
    lines.push("", "## Remaining Rule-Engine Misses", "");
    for (const miss of report.misses) {
      lines.push(
        `- \`[${miss.category}]\` (${miss.lang}) "${miss.text}" — expected \`${miss.expected}\`, got \`${miss.actual}\``
      );
    }
  } else {
    lines.push("", "## Notes", "", "All automated rule-engine test phrases matched their expected outcome.");
  }

  lines.push("");
  return lines.join("\n");
}

function main(): void {
  const evalDir = path.resolve(process.cwd(), "eval");
  const phrasesPath = path.join(evalDir, "phrases.json");
  const resultsPath = path.join(evalDir, "results.md");

  const dataset = JSON.parse(
    fs.readFileSync(phrasesPath, "utf-8")
  ) as EvalDataset;
  const report = evaluateDataset(dataset);
  const markdown = formatEvalMarkdown(report, dataset);

  fs.writeFileSync(resultsPath, markdown, "utf-8");
  mergeBuildStats({
    checkedAt: new Date().toISOString().slice(0, 10),
    eval: {
      commands: report.commandAccuracy.overall,
      guides: report.guideAccuracy.overall,
      safetyRecall: report.safetyRecall.overall,
      falseAlarms: report.falseAlarmRate.overall,
    },
  });
  console.log(markdown);
}

const isMain =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1] !== undefined &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  main();
}
