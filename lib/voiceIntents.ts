/**
 * Pure UI-level voice intent helpers for "show my screen", off-script scope
 * replies ("what can you do", out-of-scope topics, unsupported scripts),
 * and detecting unknown-task fallback replies without weakening safety rules.
 */
import { MESSAGES } from "@/lib/messages";
import { normalize } from "@/lib/normalize";
import type { Lang } from "@/lib/types";

const SHOW_SCREEN_PHRASES = [
  "show my screen",
  "see my screen",
  "look at my screen",
  "read my screen",
  "check my screen",
  "share my screen",
  "share screen",
  "my screen",
  "screen paaru",
  "screen kaatu",
  "en screen",
  "screen dekho",
  "meri screen",
  "திரையைப் பார்",
  "திரையை காட்டு",
  "मेरी स्क्रीन देखो",
  "स्क्रीन देखो",
  "स्क्रीन दिखाओ",
];

const CAPABILITY_PHRASES = [
  "what can you do",
  "what do you do",
  "what all can you do",
  "what can you help",
  "நீ என்ன செய்யும்",
  "நீங்கள் என்ன செய்வீர்கள்",
  "நீ என்ன செய்ய முடியும்",
  "என்ன உதவி செய்ய முடியும்",
  "तुम क्या कर सकते हो",
  "आप क्या कर सकते हैं",
  "क्या मदद कर सकते हो",
];

const OUT_OF_SCOPE_PATTERN =
  /\b(?:weather|forecast|temperature|rain today|news|headlines|joke|jokes|funny story|riddle|cricket score|ipl|recipe|horoscope|astrology|capital of|prime minister|president of)\b/i;

const OUT_OF_SCOPE_NON_LATIN = [
  "வானிலை",
  "செய்தி",
  "ஜோக்",
  "நகைச்சுவை",
  "சமையல்",
  "ராசிபலன்",
  "मौसम",
  "समाचार",
  "चुटकुला",
  "चुटकुले",
  "मज़ाक",
  "रेसिपी",
  "राशिफल",
];

// Unicode blocks for Kannada, Telugu, Malayalam, Bengali, and Gujarati.
const UNSUPPORTED_SCRIPT_REGEX =
  /[\u0C80-\u0CFF\u0C00-\u0C7F\u0D00-\u0D7F\u0980-\u09FF\u0A80-\u0AFF]/;

// Distinct Marathi Devanagari markers that do not occur in normal Hindi prompts.
const MARATHI_MARKERS = [
  "मराठी",
  "माझं",
  "माझे",
  "माझा",
  "तुम्ही",
  "आहे",
  "आहेत",
  "मला",
  "कसं",
  "करायचे",
];

/**
 * Returns true when an utterance asks BharatByte to look at a screenshot.
 */
export function isShowMyScreenUtterance(rawText: string): boolean {
  const lower = rawText.trim().toLowerCase();
  if (!lower) return false;
  return SHOW_SCREEN_PHRASES.some((phrase) => lower.includes(phrase));
}

/**
 * Returns true when an utterance asks what BharatByte can do.
 */
export function isWhatCanYouDoUtterance(rawText: string): boolean {
  const norm = normalize(rawText);
  if (!norm) return false;
  return CAPABILITY_PHRASES.some((phrase) => norm.includes(normalize(phrase)));
}

/**
 * Returns true when an utterance uses Kannada, Telugu, Malayalam, Bengali, Gujarati, or Marathi.
 */
export function isUnsupportedIndianLanguage(rawText: string): boolean {
  if (!rawText) return false;
  if (UNSUPPORTED_SCRIPT_REGEX.test(rawText)) return true;

  const tokens = normalize(rawText).split(" ").filter(Boolean);
  return MARATHI_MARKERS.some((marker) => tokens.includes(normalize(marker)));
}

/**
 * Returns true for clear non-phone general topics (weather, news, jokes, general facts).
 */
export function isOutOfScopeUtterance(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed) return false;
  if (OUT_OF_SCOPE_PATTERN.test(trimmed)) return true;
  const norm = normalize(trimmed);
  return OUT_OF_SCOPE_NON_LATIN.some((phrase) =>
    norm.includes(normalize(phrase))
  );
}

/**
 * Returns true when the engine returned its generic idle clarification reply
 * (meaning neither the rule router nor optional AI matched a known task).
 */
export function isUnknownTaskReply(replyText: string, lang: Lang): boolean {
  return replyText === MESSAGES.idleClarifyAll[lang];
}
