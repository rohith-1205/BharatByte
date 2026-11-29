/**
 * Unit tests for Unicode-safe text normalization.
 */
import { describe, expect, it } from "vitest";
import { normalize } from "@/lib/normalize";

describe("normalize", () => {
  it("lowercases, trims, strips punctuation, and collapses spaces", () => {
    expect(normalize("  Hello,   I'm STUCK!!  ")).toBe("hello im stuck");
  });

  it("preserves Tamil and Devanagari letters and vowel marks", () => {
    expect(normalize("  முடிஞ்சுது!  திரும்ப சொல்லு? ")).toBe(
      "முடிஞ்சுது திரும்ப சொல்லு"
    );
    expect(normalize("  हो गया, समझ नहीं आया! ")).toBe(
      "हो गया समझ नहीं आया"
    );
  });
});
