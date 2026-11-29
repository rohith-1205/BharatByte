/**
 * Guide loader and step lookup helpers for BharatByte's fixed JSON guides.
 * IMPORTANT: The Tamil/Hindi text and button labels across guides/swiggy_change_address.json,
 * guides/whatsapp_video_call.json, and guides/uber_book_ride.json must be checked
 * by a native speaker against the real apps before production release.
 */
import rawSwiggyGuide from "@/guides/swiggy_change_address.json";
import rawUberGuide from "@/guides/uber_book_ride.json";
import rawWhatsappGuide from "@/guides/whatsapp_video_call.json";
import type { Guide, GuideStep } from "@/lib/types";

export const swiggyChangeAddressGuide: Guide = rawSwiggyGuide as Guide;
export const whatsappVideoCallGuide: Guide = rawWhatsappGuide as Guide;
export const uberBookRideGuide: Guide = rawUberGuide as Guide;

export const ALL_GUIDES: Guide[] = [
  swiggyChangeAddressGuide,
  whatsappVideoCallGuide,
  uberBookRideGuide,
];

/**
 * Looks up a guide by guide_id, returning undefined if not found.
 */
export function getGuideById(guideId: string | null): Guide | undefined {
  if (!guideId) return undefined;
  return ALL_GUIDES.find((guide) => guide.guide_id === guideId);
}

/**
 * Looks up a step by step_id inside a loaded guide.
 * Returns undefined if the step_id is not found.
 */
export function getStep(guide: Guide, stepId: string): GuideStep | undefined {
  return guide.steps.find((step) => step.step_id === stepId);
}
