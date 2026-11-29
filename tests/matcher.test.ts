/**
 * Unit tests for Levenshtein distance and fuzzy phrase matching.
 */
import { describe, expect, it } from "vitest";
import { fuzzyIncludes, levenshtein, matchAny } from "@/lib/matcher";

describe("matcher", () => {
  it("computes Levenshtein edit distance accurately", () => {
    expect(levenshtein("done", "done")).toBe(0);
    expect(levenshtein("done", "dne")).toBe(1);
    expect(levenshtein("repeat", "repeta")).toBe(2);
  });

  it("matches exact and fuzzy word windows within maxDistanceRatio", () => {
    expect(fuzzyIncludes("Ok I am finised now", "finished")).toBe(true);
    expect(fuzzyIncludes("Thirumba solu please", "thirumba sollu")).toBe(true);
    expect(fuzzyIncludes("Hello world", "mudinjiduchu")).toBe(false);
  });

  it("returns the best matching phrase via matchAny", () => {
    const phrases = ["done", "ok done", "repeat", "go back"];
    expect(matchAny("ok dne now", phrases)).toBe("ok done");
    expect(matchAny("something unrelated", phrases)).toBeNull();
  });
});
