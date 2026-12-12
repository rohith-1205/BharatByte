/**
 * Real-screenshot OCR word fixture tests verifying v1.2 target words, whole-line
 * tie-breaking in findTarget, step-sync safety in matchStepScreen, and payment guardrails.
 */
import { describe, expect, it } from "vitest";
import { swiggyChangeAddressGuide, uberBookRideGuide } from "@/lib/guides";
import { isPaymentActionTarget } from "@/lib/paymentPatterns";
import { findTarget } from "@/lib/screen/findTarget";
import { matchStepScreen } from "@/lib/screen/matchStepScreen";
import type { OcrDetectedWord } from "@/lib/screen/ocr";

function ocrWord(
  text: string,
  x: number,
  y: number,
  width: number,
  height = 28,
  confidence = 92
): OcrDetectedWord {
  return { text, confidence, box: { x, y, width, height } };
}

describe("Real-screen OCR fixtures (v1.2)", () => {
  // Reproduces iPhone Uber pickup confirmation screen: top heading "Confirm pickup spot"
  // and standalone bottom button "Confirm pickup".
  it("1. Uber pickup screen picks the whole-line button 'Confirm pickup' box over heading 'Confirm pickup spot'", () => {
    const words: OcrDetectedWord[] = [
      ocrWord("Confirm", 40, 110, 90, 30),
      ocrWord("pickup", 138, 110, 80, 30),
      ocrWord("spot", 226, 110, 55, 30),
      ocrWord("Drag", 80, 152, 50, 22),
      ocrWord("map", 136, 152, 44, 22),
      ocrWord("to", 186, 152, 24, 22),
      ocrWord("move", 216, 152, 54, 22),
      ocrWord("pin", 276, 152, 34, 22),
      ocrWord("Confirm", 95, 760, 95, 42),
      ocrWord("pickup", 198, 760, 85, 42),
    ];

    const result = findTarget(
      words,
      uberBookRideGuide.steps[3].target_words ?? []
    );
    expect(result).toEqual({
      status: "found",
      confidence: 92,
      box: { x: 95, y: 760, width: 188, height: 42 },
    });
  });

  // Reproduces an ambiguous screen where two standalone whole-line "Confirm pickup" matches exist.
  it("2. Uber pickup screen with two whole-line 'Confirm pickup' matches still returns 'multiple'", () => {
    const words: OcrDetectedWord[] = [
      ocrWord("Confirm", 95, 220, 95, 36),
      ocrWord("pickup", 198, 220, 85, 36),
      ocrWord("Confirm", 95, 760, 95, 42),
      ocrWord("pickup", 198, 760, 85, 42),
    ];

    const result = findTarget(
      words,
      uberBookRideGuide.steps[3].target_words ?? []
    );
    expect(result.status).toBe("multiple");
    expect(result.box).toBeUndefined();
  });

  // Reproduces iPhone Uber ride list (Economy / Bike Saver / Go Priority / Auto 3 ₹856.55 / Go Rentals).
  it("3. Uber ride list finds 'Auto' with the exact Auto card box", () => {
    const words: OcrDetectedWord[] = [
      ocrWord("Economy", 24, 240, 95, 26),
      ocrWord("No", 24, 272, 30, 20),
      ocrWord("bargaining", 60, 272, 95, 20),
      ocrWord("Bike", 96, 320, 48, 28),
      ocrWord("Saver", 150, 320, 62, 28),
      ocrWord("₹195.00", 290, 320, 75, 28),
      ocrWord("Go", 96, 380, 32, 28),
      ocrWord("Priority", 134, 380, 78, 28),
      ocrWord("₹942.00", 290, 380, 75, 28),
      ocrWord("Auto", 96, 445, 58, 30),
      ocrWord("3", 162, 445, 16, 30),
      ocrWord("₹856.55", 290, 445, 78, 30),
      ocrWord("Go", 96, 510, 32, 28),
      ocrWord("Rentals", 134, 510, 78, 28),
    ];

    const result = findTarget(
      words,
      uberBookRideGuide.steps[2].target_words ?? []
    );
    expect(result).toEqual({
      status: "found",
      confidence: 92,
      box: { x: 96, y: 445, width: 58, height: 30 },
    });
  });

  // Reproduces iPhone Swiggy map confirmation screen with "Confirm & proceed" and OCR-dropped-& variant.
  it("4. Swiggy map screen finds 'Confirm & proceed' and also finds 'Confirm proceed' when '&' is dropped", () => {
    const withAmpersand: OcrDetectedWord[] = [
      ocrWord("Search", 32, 120, 70, 26),
      ocrWord("an", 108, 120, 24, 26),
      ocrWord("area", 138, 120, 46, 26),
      ocrWord("or", 190, 120, 22, 26),
      ocrWord("address", 218, 120, 82, 26),
      ocrWord("Confirm", 82, 748, 92, 40),
      ocrWord("&", 180, 748, 18, 40),
      ocrWord("proceed", 204, 748, 92, 40),
    ];

    const foundWithAmp = findTarget(
      withAmpersand,
      swiggyChangeAddressGuide.steps[2].target_words ?? []
    );
    expect(foundWithAmp).toEqual({
      status: "found",
      confidence: 92,
      box: { x: 82, y: 748, width: 214, height: 40 },
    });

    const droppedAmpersand: OcrDetectedWord[] = [
      ocrWord("Search", 32, 120, 70, 26),
      ocrWord("an", 108, 120, 24, 26),
      ocrWord("area", 138, 120, 46, 26),
      ocrWord("or", 190, 120, 22, 26),
      ocrWord("address", 218, 120, 82, 26),
      ocrWord("Confirm", 82, 748, 92, 40),
      ocrWord("proceed", 184, 748, 92, 40),
    ];

    const foundNoAmp = findTarget(
      droppedAmpersand,
      swiggyChangeAddressGuide.steps[2].target_words ?? []
    );
    expect(foundNoAmp).toEqual({
      status: "found",
      confidence: 92,
      box: { x: 82, y: 748, width: 194, height: 40 },
    });
  });

  // Reproduces iPhone Swiggy Location Details form containing the field label "Save address as *".
  it("5. Swiggy form with 'Save address as *' never draws a target ring on step_04", () => {
    const formWords: OcrDetectedWord[] = [
      ocrWord("Location", 28, 120, 92, 28),
      ocrWord("Details", 126, 120, 74, 28),
      ocrWord("House", 28, 240, 62, 24),
      ocrWord("/", 94, 240, 12, 24),
      ocrWord("Flat", 110, 240, 40, 24),
      ocrWord("number", 156, 240, 76, 24),
      ocrWord("Floor", 28, 320, 56, 24),
      ocrWord("Receiver", 28, 420, 88, 24),
      ocrWord("Details", 122, 420, 74, 24),
      ocrWord("Save", 28, 520, 48, 24),
      ocrWord("address", 82, 520, 80, 24),
      ocrWord("as", 168, 520, 26, 24),
      ocrWord("*", 198, 520, 12, 24),
    ];

    const targetResult = findTarget(
      formWords,
      swiggyChangeAddressGuide.steps[3].target_words ?? []
    );
    expect(targetResult).toEqual({ status: "not_found", confidence: 0 });
    expect(targetResult.box).toBeUndefined();

    // And evaluating step_04 directly must not place a box on "Save address as *"
    const stepDecision = matchStepScreen(
      formWords,
      swiggyChangeAddressGuide,
      3,
      0,
      120
    );
    expect(stepDecision.targetStepIndex).toBe(3);
    expect(stepDecision.match.box).toBeUndefined();
  });

  // Reproduces real Swiggy and Uber screens across consecutive vs 2-steps-ahead transitions.
  it("6. matchStepScreen picks the right step for real screens and never skips 2 steps", () => {
    const swiggyMapWords: OcrDetectedWord[] = [
      ocrWord("Search", 32, 120, 70, 26),
      ocrWord("an", 108, 120, 24, 26),
      ocrWord("area", 138, 120, 46, 26),
      ocrWord("or", 190, 120, 22, 26),
      ocrWord("address", 218, 120, 82, 26),
      ocrWord("away", 40, 620, 52, 22),
      ocrWord("from", 98, 620, 48, 22),
      ocrWord("your", 152, 620, 46, 22),
      ocrWord("current", 204, 620, 70, 22),
      ocrWord("location", 280, 620, 80, 22),
      ocrWord("Confirm", 82, 748, 92, 40),
      ocrWord("&", 180, 748, 18, 40),
      ocrWord("proceed", 204, 748, 92, 40),
    ];

    // On step_02 (index 1, address_list), seeing step_03 map screen advances cleanly 1 step to index 2.
    const advanceMap = matchStepScreen(
      swiggyMapWords,
      swiggyChangeAddressGuide,
      1,
      0,
      110
    );
    expect(advanceMap.outcome).toBe("next");
    expect(advanceMap.targetStepIndex).toBe(2);
    expect(advanceMap.match.status).toBe("found");
    expect(advanceMap.match.box).toEqual({ x: 82, y: 748, width: 214, height: 40 });

    // On step_01 (index 0), seeing step_03 map screen must NEVER skip 2 steps to index 2.
    const noSkipSwiggy = matchStepScreen(
      swiggyMapWords,
      swiggyChangeAddressGuide,
      0,
      0,
      110
    );
    expect(noSkipSwiggy.outcome).toBe("neither");
    expect(noSkipSwiggy.targetStepIndex).toBe(0);

    const uberPickupWords: OcrDetectedWord[] = [
      ocrWord("Confirm", 40, 110, 90, 30),
      ocrWord("pickup", 138, 110, 80, 30),
      ocrWord("spot", 226, 110, 55, 30),
      ocrWord("Drag", 80, 152, 50, 22),
      ocrWord("map", 136, 152, 44, 22),
      ocrWord("to", 186, 152, 24, 22),
      ocrWord("move", 216, 152, 54, 22),
      ocrWord("pin", 276, 152, 34, 22),
      ocrWord("Confirm", 95, 760, 95, 42),
      ocrWord("pickup", 198, 760, 85, 42),
    ];

    // On step_03 (index 2), seeing pickup screen advances cleanly to step_04 (index 3) with button box.
    const advancePickup = matchStepScreen(
      uberPickupWords,
      uberBookRideGuide,
      2,
      0,
      130
    );
    expect(advancePickup.outcome).toBe("next");
    expect(advancePickup.targetStepIndex).toBe(3);
    expect(advancePickup.match.status).toBe("found");
    expect(advancePickup.match.box).toEqual({ x: 95, y: 760, width: 188, height: 42 });

    // On step_01 (index 0) or step_02 (index 1), Uber pickup screen must NEVER jump to step_04.
    const noSkipUber = matchStepScreen(
      uberPickupWords,
      uberBookRideGuide,
      0,
      0,
      130
    );
    expect(noSkipUber.outcome).toBe("neither");
    expect(noSkipUber.targetStepIndex).toBe(0);
  });

  // Verifies payment caution never false-alarms on ride-selection, pickup-confirm, or map-confirm targets.
  it("7. isPaymentActionTarget is false for 'Auto' (with ₹ prices), 'Confirm pickup', and 'Confirm & proceed' (no ₹)", () => {
    expect(
      isPaymentActionTarget("Auto", [
        { text: "Bike Saver ₹195.00" },
        { text: "Auto 3 ₹856.55" },
      ])
    ).toBe(false);

    expect(
      isPaymentActionTarget("Confirm pickup", [
        { text: "Confirm pickup spot" },
        { text: "Drag map to move pin" },
        { text: "Confirm pickup" },
      ])
    ).toBe(false);

    expect(
      isPaymentActionTarget("Confirm & proceed", [
        { text: "Search an area or address" },
        { text: "Confirm & proceed" },
      ])
    ).toBe(false);
  });
});
