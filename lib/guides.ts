/**
 * Guide loader and step lookup helpers for BharatByte's fixed JSON guides.
 * IMPORTANT: The Tamil and Hindi text in guides/swiggy_change_address.json
 * must be checked by a native speaker before production release.
 */
import rawSwiggyGuide from "@/guides/swiggy_change_address.json";
import type { Guide, GuideStep } from "@/lib/types";

export const swiggyChangeAddressGuide: Guide = rawSwiggyGuide as Guide;

/**
 * Looks up a step by step_id inside a loaded guide.
 * Returns undefined if the step_id is not found.
 */
export function getStep(guide: Guide, stepId: string): GuideStep | undefined {
  return guide.steps.find((step) => step.step_id === stepId);
}
