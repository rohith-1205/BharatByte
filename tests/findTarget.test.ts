/**
 * Unit tests for on-device OCR UI target matching (findTarget).
 */
import { describe, expect, it } from "vitest";
import { findTarget } from "@/lib/screen/findTarget";
import type { OcrWord } from "@/lib/screen/types";

function makeWord(
  text: string,
  bbox: { x0: number; y0: number; x1: number; y1: number },
  confidence = 90
): OcrWord {
  return { text, confidence, bbox };
}

describe("findTarget", () => {
  it("finds an exact single-word match", () => {
    const words: OcrWord[] = [
      makeWord("Home", { x0: 10, y0: 10, x1: 70, y1: 34 }, 88),
      makeWord("Save", { x0: 20, y0: 200, x1: 120, y1: 240 }, 94),
    ];

    const result = findTarget(words, ["Save"]);
    expect(result).toEqual({
      status: "found",
      box: { x: 20, y: 200, width: 100, height: 40 },
      confidence: 94,
    });
  });

  it("matches case-insensitively", () => {
    const words: OcrWord[] = [
      makeWord("CONTINUE", { x0: 40, y0: 300, x1: 180, y1: 340 }, 85),
    ];

    const result = findTarget(words, ["continue"]);
    expect(result).toEqual({
      status: "found",
      box: { x: 40, y: 300, width: 140, height: 40 },
      confidence: 85,
    });
  });

  it("joins a two-word phrase across neighbouring words on the same line", () => {
    const words: OcrWord[] = [
      makeWord("Video", { x0: 20, y0: 100, x1: 90, y1: 128 }, 92),
      makeWord("Call", { x0: 98, y0: 101, x1: 155, y1: 129 }, 86),
    ];

    const result = findTarget(words, ["video call"]);
    expect(result).toEqual({
      status: "found",
      box: { x: 20, y: 100, width: 135, height: 29 },
      confidence: 86,
    });
  });

  it("returns multiple when two separate matches exist on screen", () => {
    const words: OcrWord[] = [
      makeWord("Add", { x0: 20, y0: 80, x1: 70, y1: 110 }, 91),
      makeWord("Add", { x0: 20, y0: 220, x1: 70, y1: 250 }, 89),
    ];

    const result = findTarget(words, ["Add"]);
    expect(result.status).toBe("multiple");
    expect(result.box).toBeUndefined();
  });

  it("returns not_found when no words match", () => {
    const words: OcrWord[] = [
      makeWord("Home", { x0: 10, y0: 10, x1: 70, y1: 34 }, 90),
    ];

    const result = findTarget(words, ["Checkout"]);
    expect(result.status).toBe("not_found");
    expect(result.box).toBeUndefined();
  });

  it("returns not_found when OCR confidence is below 60", () => {
    const words: OcrWord[] = [
      makeWord("Save", { x0: 20, y0: 200, x1: 120, y1: 240 }, 55),
    ];

    const result = findTarget(words, ["Save"]);
    expect(result.status).toBe("not_found");
    expect(result.box).toBeUndefined();
  });
});
