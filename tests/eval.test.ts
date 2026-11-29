/**
 * Verification tests for the repeatable evaluation dataset and runner
 * in eval/phrases.json and eval/run-eval.ts.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  evaluateDataset,
  formatEvalMarkdown,
  type EvalDataset,
} from "@/eval/run-eval";
import type { Command } from "@/lib/commands";
import { ALL_GUIDES } from "@/lib/guides";

function loadDataset(): EvalDataset {
  const filePath = path.resolve(process.cwd(), "eval", "phrases.json");
  return JSON.parse(fs.readFileSync(filePath, "utf-8")) as EvalDataset;
}

describe("Repeatable evaluation dataset & runner", () => {
  it("has >=10 phrases per command, >=8 per guide, and >=20 risky + >=20 harmless safety cases", () => {
    const dataset = loadDataset();

    const commands: Command[] = [
      "done",
      "repeat",
      "simplify",
      "back",
      "stuck",
      "help",
    ];
    for (const cmd of commands) {
      const items = dataset.commands.filter((c) => c.expected === cmd);
      expect(items.length).toBeGreaterThanOrEqual(10);
      expect(items.some((c) => c.lang === "en")).toBe(true);
      expect(items.some((c) => c.lang === "ta")).toBe(true);
      expect(items.some((c) => c.lang === "hi")).toBe(true);
    }

    for (const guide of ALL_GUIDES) {
      const items = dataset.guides.filter((g) => g.expected === guide.guide_id);
      expect(items.length).toBeGreaterThanOrEqual(8);
    }

    const risky = dataset.safety.filter((s) => s.risky);
    const harmless = dataset.safety.filter((s) => !s.risky);
    expect(risky.length).toBeGreaterThanOrEqual(20);
    expect(harmless.length).toBeGreaterThanOrEqual(20);
  });

  it("evaluates the rule engine and formats the markdown summary clearly distinguishing text vs. voice", () => {
    const dataset = loadDataset();
    const report = evaluateDataset(dataset);
    const markdown = formatEvalMarkdown(report, dataset);

    expect(markdown).toContain("| Metric | en | ta | hi | mixed | overall |");
    expect(markdown).toContain("| Command accuracy |");
    expect(markdown).toContain("| Guide detection accuracy |");
    expect(markdown).toContain("| Safety recall |");
    expect(markdown).toContain("| False alarm rate |");
    expect(markdown).toContain("automated text accuracy");
    expect(markdown).toContain("Voice accuracy");
    expect(markdown).toContain("voice-sheet.md");
  });
});
