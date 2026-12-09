/**
 * Guide loader and step lookup helpers for BharatByte's fixed JSON guides.
 * IMPORTANT: The Tamil/Hindi text and button labels across guides/swiggy_change_address.json,
 * guides/whatsapp_video_call.json, and guides/uber_book_ride.json must be checked
 * by a native speaker against the real apps before production release.
 */
import rawSwiggyGuide from "@/guides/swiggy_change_address.json";
import rawUberGuide from "@/guides/uber_book_ride.json";
import rawWhatsappGuide from "@/guides/whatsapp_video_call.json";
import type { GuideV2 } from "@/lib/contracts/guide";
import type { Guide, GuideStep, Lang, LocalText } from "@/lib/types";

export const swiggyChangeAddressGuide: Guide = rawSwiggyGuide as Guide;
export const whatsappVideoCallGuide: Guide = rawWhatsappGuide as Guide;
export const uberBookRideGuide: Guide = rawUberGuide as Guide;

const OFFICIAL_GUIDES: Guide[] = [
  swiggyChangeAddressGuide,
  whatsappVideoCallGuide,
  uberBookRideGuide,
];

export const ALL_GUIDES: Guide[] = OFFICIAL_GUIDES;

let familyGuidesRegistry: Guide[] = [];

const KNOWN_APP_NAMES: Record<string, string> = {
  youtube: "YouTube",
  whatsapp: "WhatsApp",
  swiggy: "Swiggy",
  uber: "Uber",
  zomato: "Zomato",
  paytm: "Paytm",
  gpay: "GPay",
  phonepe: "PhonePe",
  chrome: "Chrome",
  camera: "Camera",
  settings: "Settings",
};

function formatAppName(appId: string): string {
  const lower = appId.trim().toLowerCase();
  if (KNOWN_APP_NAMES[lower]) return KNOWN_APP_NAMES[lower];
  return appId
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function fillLocalText(
  partial: Partial<Record<Lang, string>>,
  primaryLang: Lang
): LocalText {
  const fallback =
    partial[primaryLang] ?? partial.en ?? partial.ta ?? partial.hi ?? "";
  return {
    en: partial.en ?? fallback,
    ta: partial.ta ?? fallback,
    hi: partial.hi ?? fallback,
  };
}

/**
 * Adapts a single-language family Guide v2 into the runtime Guide shape used by
 * the engine, filling missing languages with the guide's own-language text and
 * mapping every step onto the simulated "real_app" screen.
 */
export function adaptFamilyGuide(raw: GuideV2): Guide {
  const guideLang: Lang = raw.languages[0] ?? "en";

  const adaptedSteps: GuideStep[] = raw.steps.map((step) => ({
    step_id: step.step_id,
    screen: "real_app",
    target: null,
    instruction_text: fillLocalText(step.instruction_text, guideLang),
    simple_text: fillLocalText(step.simple_text, guideLang),
    expected_screen_keywords: step.expected_screen_keywords ?? [],
    completion_signal: "user_says_done",
    next_step: step.next_step,
    target_words: step.target_words ?? [],
  }));

  return {
    app_id: raw.app_id,
    app_name: formatAppName(raw.app_id),
    guide_id: raw.guide_id,
    guide_version: raw.guide_version,
    title: fillLocalText(raw.title, guideLang),
    start_phrases: raw.start_phrases,
    steps: adaptedSteps,
    source: "family",
    languages: [guideLang],
  };
}

/** Updates the runtime registry of family-authored guides (clear with []). */
export function setFamilyGuides(guides: GuideV2[]): void {
  familyGuidesRegistry = guides
    .filter((g) => g && g.source === "family" && Array.isArray(g.steps))
    .map(adaptFamilyGuide);
}

/** Returns all official guides plus currently active family-authored guides. */
export function getAllGuides(): Guide[] {
  return [...OFFICIAL_GUIDES, ...familyGuidesRegistry];
}

/**
 * Looks up a guide by guide_id across official and family guides,
 * returning undefined if not found.
 */
export function getGuideById(guideId: string | null): Guide | undefined {
  if (!guideId) return undefined;
  return getAllGuides().find((guide) => guide.guide_id === guideId);
}

/**
 * Looks up a step by step_id inside a loaded guide.
 * Returns undefined if the step_id is not found.
 */
export function getStep(guide: Guide, stepId: string): GuideStep | undefined {
  return guide.steps.find((step) => step.step_id === stepId);
}
