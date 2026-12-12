/**
 * Shared types and formatting helpers for public/build-stats.json.
 * Client components may import types from here without pulling Node fs into the browser.
 */
export interface StatRatio {
  hits: number;
  total: number;
}

export interface BuildStats {
  checkedAt: string;
  eval: {
    commands: StatRatio;
    guides: StatRatio;
    safetyRecall: StatRatio;
    falseAlarms: StatRatio;
  };
  tests: {
    passed: number;
    total: number;
  };
}
