/**
 * Unit tests for multilingual command detection across English,
 * romanised Tamil/Hindi, native Tamil/Devanagari scripts, and misspellings.
 */
import { describe, expect, it } from "vitest";
import { detectCommand, type Command } from "@/lib/commands";

describe("detectCommand", () => {
  const cases: Array<{
    command: Command;
    samples: string[];
  }> = [
    {
      command: "done",
      samples: [
        "ok done",
        "mudinjiduchu",
        "முடிஞ்சுது",
        "ho gaya",
        "हो गया",
        // 2 misspellings
        "finised",
        "mudinjiduch",
      ],
    },
    {
      command: "repeat",
      samples: [
        "say again",
        "thirumba sollu",
        "திரும்ப சொல்லு",
        "dobara bolo",
        "दोबारा बोलो",
        // 2 misspellings
        "repeet",
        "thirumba solu",
      ],
    },
    {
      command: "simplify",
      samples: [
        "i don't understand",
        "puriyala",
        "புரியவில்லை",
        "samajh nahi aaya",
        "समझ नहीं आया",
        // 2 misspellings
        "puriyla",
        "i dont understnd",
      ],
    },
    {
      command: "back",
      samples: [
        "go back",
        "pinnadi po",
        "பின்னாடி போ",
        "peeche jao",
        "पीछे जाओ",
        // 2 misspellings
        "previos",
        "go bak",
      ],
    },
    {
      command: "stuck",
      samples: [
        "i'm stuck",
        "maatikiten",
        "மாட்டிக்கிட்டேன்",
        "atak gaya",
        "अटक गया",
        // 2 misspellings
        "im stuk",
        "matikiten",
      ],
    },
    {
      command: "help",
      samples: [
        "help me",
        "help pannunga",
        "உதவி",
        "madad karo",
        "मदद करो",
        // 2 misspellings
        "hlp me",
        "madad kro",
      ],
    },
  ];

  for (const { command, samples } of cases) {
    it(`detects '${command}' in English, romanised, native scripts, and misspellings`, () => {
      for (const sample of samples) {
        expect(detectCommand(sample)).toBe(command);
      }
    });
  }

  it("returns null for unrelated utterances", () => {
    expect(detectCommand("I ordered masala dosa")).toBeNull();
  });
});
