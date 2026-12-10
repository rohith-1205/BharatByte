/**
 * Unit tests for lib/screen/screenLines.ts using a realistic Swiggy cart OCR fixture.
 * Verifies status-bar removal, OCR noise filtering, on-device address masking,
 * quantity stepper normalization, bottom-first prioritization, duplicate merging,
 * and the 60-line / 2000-character caps.
 */
import { describe, expect, it } from "vitest";
import { findBlackoutBoxes } from "@/lib/screen/blackout";
import {
  buildScreenLines,
  MAX_SCREEN_LINES,
  MAX_SCREEN_TOTAL_CHARS,
} from "@/lib/screen/screenLines";
import type { OcrWord } from "@/lib/screen/types";

function rowWords(
  texts: string[],
  y0: number,
  options: { startX?: number; height?: number; confidence?: number } = {}
): OcrWord[] {
  const height = options.height ?? 30;
  const confidence = options.confidence ?? 92;
  let x = options.startX ?? 30;

  return texts.map((text) => {
    const width = Math.max(24, text.length * 16);
    const word: OcrWord = {
      text,
      confidence,
      box: { x, y: y0, width, height },
    };
    x += width + 12;
    return word;
  });
}

describe("buildScreenLines", () => {
  it("cleans a real Swiggy cart: drops status bar & noise, hides address, formats stepper, keeps Add Items & Pay ₹205 first", () => {
    const imageHeight = 2400;
    const words: OcrWord[] = [
      // Status bar in top 5% (center y = 45 / 2400 = 1.8%)
      ...rowWords(["00:16", "ull", "5G"], 30),
      // Top navigation
      ...rowWords(["Swiggy", "Cart"], 180),
      // Street address with Home label in top 25%
      ...rowWords(
        [
          "Home",
          "Block",
          "3",
          "G1,",
          "Arunachalam",
          "Road,",
          "Saligramam",
        ],
        360
      ),
      // Low-confidence 1-2 char OCR noise
      { text: "Vv", confidence: 40, box: { x: 20, y: 650, width: 22, height: 22 } },
      { text: "®", confidence: 35, box: { x: 60, y: 650, width: 18, height: 22 } },
      { text: "#", confidence: 42, box: { x: 90, y: 650, width: 18, height: 22 } },
      { text: "|", confidence: 30, box: { x: 120, y: 650, width: 12, height: 22 } },
      // Item + Customize + quantity stepper with low-confidence +/- symbols
      ...rowWords(["Mini", "Idli", "Sambar"], 780),
      ...rowWords(["Customize"], 830),
      { text: "-", confidence: 42, box: { x: 500, y: 830, width: 18, height: 26 } },
      { text: "1", confidence: 93, box: { x: 528, y: 830, width: 18, height: 26 } },
      { text: "+", confidence: 45, box: { x: 556, y: 830, width: 18, height: 26 } },
      { text: "-", confidence: 42, box: { x: 500, y: 890, width: 18, height: 26 } },
      { text: "2", confidence: 93, box: { x: 528, y: 890, width: 18, height: 26 } },
      { text: "+", confidence: 45, box: { x: 556, y: 890, width: 18, height: 26 } },
      ...rowWords(["Add", "Items"], 960),
    ];

    // Add 120+ extra middle-zone words across many long lines to simulate heavy scrolling clutter.
    for (let row = 0; row < 25; row += 1) {
      const y = 1020 + row * 34;
      words.push(
        ...rowWords(
          [
            `Recommended`,
            `item`,
            `number`,
            `${row + 1}`,
            `with`,
            `extra`,
            `toppings`,
          ],
          y
        )
      );
    }

    // Bottom payment bar in bottom 20% (y = 2220 / 2400 = 92.5%)
    words.push(...rowWords(["Pay", "₹205"], 2210));

    const blackoutBoxes = findBlackoutBoxes(words);
    const lines = buildScreenLines(words, blackoutBoxes, imageHeight);
    const joined = lines.map((l) => l.text).join("\n");

    // Status bar & OCR noise dropped
    expect(joined).not.toContain("00:16");
    expect(joined).not.toContain("5G");
    expect(lines.some((l) => ["Vv", "®", "#", "|"].includes(l.text))).toBe(false);

    // Street address masked on-device while preserving "Home" label
    expect(lines.some((l) => l.text === "Home [address hidden]")).toBe(true);
    expect(joined).not.toContain("Arunachalam");

    // Stepper normalized (both inline next to Customize and standalone)
    expect(lines.some((l) => l.text === "Customize quantity: − 1 +")).toBe(true);
    expect(lines.some((l) => l.text === "quantity: − 2 +")).toBe(true);

    // Bottom lines come FIRST, and short buttons survive 120+ words
    expect(lines[0]).toEqual({ text: "Pay ₹205", zone: "bottom" });
    expect(lines.some((l) => l.text === "Add Items")).toBe(true);
    expect(lines.some((l) => l.text.includes("Customize"))).toBe(true);
  });

  it("merges exact duplicates, caps line length at 60, and enforces 60-line and 2000-char caps", () => {
    const words: OcrWord[] = [];

    // Repeated duplicate line + a >60 char line + 75 long distinct lines
    words.push(...rowWords(["Checkout"], 1900));
    words.push(...rowWords(["Checkout"], 1960));
    words.push(
      ...rowWords(
        [
          "Very",
          "long",
          "banner",
          "message",
          "that",
          "exceeds",
          "sixty",
          "characters",
          "easily",
          "here",
        ],
        600
      )
    );

    for (let i = 0; i < 75; i += 1) {
      words.push(
        ...rowWords(
          [`LongDescriptionRow${i}Alpha`, `BetaGammaDeltaEpsilonZeta`],
          700 + i * 16
        )
      );
    }

    const lines = buildScreenLines(words, [], 2200);

    expect(lines.filter((l) => l.text === "Checkout")).toHaveLength(1);
    expect(lines.length).toBeLessThanOrEqual(MAX_SCREEN_LINES);
    const totalChars = lines.reduce((sum, l) => sum + l.text.length, 0);
    expect(totalChars).toBeLessThanOrEqual(MAX_SCREEN_TOTAL_CHARS);
    for (const line of lines) {
      expect(line.text.length).toBeLessThanOrEqual(60);
    }
  });
});
