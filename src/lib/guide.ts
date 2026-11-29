/**
 * Loader and deterministic lookup helpers for the fixed Swiggy address guide.
 * AI/LLM never decides or alters steps; all steps come strictly from JSON.
 */
import guideData from "@/data/swiggyAddressGuide.json";
import type {
  GuideStep,
  RecoveryGuide,
  SimulatedScreenId,
  SwiggyAddressGuide,
} from "./types";

export const SWIGGY_ADDRESS_GUIDE = guideData as SwiggyAddressGuide;

/**
 * Returns the fixed guide step for a 0-based index, clamped to valid bounds.
 */
export function getGuideStepByIndex(index: number): GuideStep {
  const steps = SWIGGY_ADDRESS_GUIDE.steps;
  const clamped = Math.max(0, Math.min(index, steps.length - 1));
  return steps[clamped];
}

/**
 * Finds the fixed guide step matching a normal simulated screen ID, if any.
 */
export function getStepIndexForScreen(screenId: SimulatedScreenId): number {
  return SWIGGY_ADDRESS_GUIDE.steps.findIndex(
    (step) => step.screenId === screenId
  );
}

/**
 * Finds the fixed recovery instruction for an unexpected simulated screen.
 */
export function getRecoveryForScreen(
  screenId: SimulatedScreenId
): RecoveryGuide | undefined {
  return SWIGGY_ADDRESS_GUIDE.recoveries.find(
    (recovery) => recovery.screenId === screenId
  );
}
