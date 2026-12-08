/**
 * Unit tests for on-device 4-to-8 digit OCR blackout box detection.
 */
import { describe, expect, it } from "vitest";
import { findBlackoutBoxes } from "@/lib/screen/blackout";
import type { OcrWord } from "@/lib/screen/types";

function makeWord(
  text: string,
  x0 = 10,
  y0 = 10,
  x1 = 90,
  y1 = 30
): OcrWord {
  return {
    text,
    confidence: 92,
    bbox: { x0, y0, x1, y1 },
  };
}

describe("findBlackoutBoxes", () => {
  it("finds 4-to-8 digit numbers including spaces and hyphens", () => {
    const words: OcrWord[] = [
      makeWord("123456", 10, 10, 80, 30),
      makeWord("1234 5678", 10, 50, 120, 70),
      makeWord("12-34-56", 10, 90, 110, 110),
    ];

    expect(findBlackoutBoxes(words)).toEqual([
      { x0: 10, y0: 10, x1: 80, y1: 30 },
      { x0: 10, y0: 50, x1: 120, y1: 70 },
      { x0: 10, y0: 90, x1: 110, y1: 110 },
    ]);
  });

  it("ignores 3-digit and 9-digit numbers", () => {
    const words: OcrWord[] = [
      makeWord("123", 10, 10, 40, 30),
      makeWord("123456789", 10, 50, 130, 70),
      makeWord("123 456 789", 10, 90, 150, 110),
    ];

    expect(findBlackoutBoxes(words)).toEqual([]);
  });

  it("ignores words containing letters", () => {
    const words: OcrWord[] = [
      makeWord("OTP1234", 10, 10, 90, 30),
      makeWord("12ab34", 10, 50, 90, 70),
      makeWord("pin-4829", 10, 90, 90, 110),
    ];

    expect(findBlackoutBoxes(words)).toEqual([]);
  });
});
