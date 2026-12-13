/**
 * Client-side plausibility guard for LLM-suggested start_task intents.
 * Prevents an LLM from jumping into the wrong guide (e.g. Uber for "food book")
 * by requiring both high confidence (>= 0.75) and an explicit anchor match in the utterance.
 */
import { normalize } from "@/lib/normalize";
import { detectGuide } from "@/lib/router";
import type { Guide } from "@/lib/types";

export const MIN_LLM_START_CONFIDENCE = 0.75;

const APP_ANCHORS: Record<string, readonly string[]> = {
  uber: ["uber", "ஊபர்", "उबर", "ubar"],
  swiggy: ["swiggy", "ஸ்விக்கி", "स्विगी", "स्विग्गी"],
  whatsapp: [
    "whatsapp",
    "வாட்ஸ்அப்",
    "வாட்சப்",
    "व्हाट्सऐप",
    "व्हाट्सएप",
  ],
};

const GUIDE_TASK_ANCHORS: Record<string, readonly string[]> = {
  uber_book_ride: [
    "cab",
    "taxi",
    "auto",
    "ride",
    "ஆட்டோ",
    "கேப்",
    "டாக்ஸி",
    "ऑटो",
    "कैब",
    "टैक्सी",
    "राइड",
  ],
  swiggy_change_address: [
    "address",
    "delivery address",
    "mugavari",
    "முகவரி",
    "पता",
  ],
  whatsapp_video_call: [
    "video call",
    "face call",
    "video chat",
    "வீடியோ கால்",
    "वीडियो कॉल",
  ],
};

const FAMILY_STOPWORDS = new Set([
  "how",
  "to",
  "the",
  "a",
  "an",
  "on",
  "in",
  "at",
  "of",
  "for",
  "with",
  "from",
  "by",
  "is",
  "are",
  "do",
  "does",
  "can",
  "could",
  "would",
  "will",
  "i",
  "my",
  "me",
  "you",
  "your",
  "want",
  "need",
  "please",
  "help",
  "what",
  "which",
  "where",
  "when",
  "who",
  "why",
  "app",
  "phone",
  "screen",
  "step",
  "steps",
  "task",
  "guide",
  "book",
  "make",
  "get",
  "open",
  "tap",
  "epdi",
  "eppadi",
  "pannanum",
  "venum",
  "sollu",
  "sollunga",
  "எப்படி",
  "என்ன",
  "செய்வது",
  "பண்ணனும்",
  "வேண்டும்",
  "வேணும்",
  "சொல்லுங்கள்",
  "சொல்லு",
  "kaise",
  "kya",
  "karna",
  "kare",
  "karein",
  "karo",
  "chahiye",
  "hai",
  "hain",
  "mein",
  "me",
  "par",
  "ko",
  "ka",
  "ki",
  "ke",
  "se",
  "कैसे",
  "क्या",
  "करना",
  "करें",
  "चाहिए",
  "है",
  "हैं",
  "में",
  "पर",
  "को",
  "का",
  "की",
  "के",
  "से",
]);

function containsAnchor(
  normText: string,
  textTokens: string[],
  rawAnchor: string
): boolean {
  const anchor = normalize(rawAnchor);
  if (!anchor) return false;

  if (anchor.includes(" ")) {
    return ` ${normText} `.includes(` ${anchor} `);
  }

  if (textTokens.includes(anchor)) {
    return true;
  }

  // Handle agglutinated Tamil/Hindi suffixes without spaces (e.g. "ஊபரில்", "ஸ்விக்கியில்").
  if (Array.from(anchor).length >= 3 && /[^\x00-\x7F]/.test(anchor)) {
    return textTokens.some((tok) => tok.startsWith(anchor));
  }

  return false;
}

/**
 * Returns true when an utterance has concrete anchor evidence for `guide`
 * (app name in any script, task anchor word, fuzzy start_phrase match via detectGuide,
 * or non-stopword content overlap for family guides).
 */
export function isPlausibleGuideStart(text: string, guide: Guide): boolean {
  const normText = normalize(text);
  if (!normText) return false;
  const textTokens = normText.split(" ").filter(Boolean);

  // 1. Check multilingual app-name anchors.
  const appIdNorm = normalize(guide.app_id);
  const appAnchors = new Set<string>(APP_ANCHORS[appIdNorm] ?? []);
  if (appIdNorm) appAnchors.add(appIdNorm);
  if (guide.app_name) appAnchors.add(normalize(guide.app_name));

  for (const anchor of appAnchors) {
    if (containsAnchor(normText, textTokens, anchor)) {
      return true;
    }
  }

  // 2. Check task-specific anchor words for official guides.
  const taskAnchors = GUIDE_TASK_ANCHORS[guide.guide_id] ?? [];
  for (const anchor of taskAnchors) {
    if (containsAnchor(normText, textTokens, anchor)) {
      return true;
    }
  }

  // 3. Check fuzzy start_phrase routing match via detectGuide.
  if (detectGuide(text).some((m) => m.guide.guide_id === guide.guide_id)) {
    return true;
  }

  // 4. For family guides, require at least one shared non-stopword from title/start_phrases.
  if (guide.source === "family") {
    const candidateTexts = [
      guide.title.en ?? "",
      guide.title.ta ?? "",
      guide.title.hi ?? "",
      ...guide.start_phrases,
    ];
    for (const phrase of candidateTexts) {
      for (const word of normalize(phrase).split(" ").filter(Boolean)) {
        if (Array.from(word).length < 2 || FAMILY_STOPWORDS.has(word)) {
          continue;
        }
        if (containsAnchor(normText, textTokens, word)) {
          return true;
        }
      }
    }
  }

  return false;
}
