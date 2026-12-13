/**
 * Detects the language ("en" | "ta" | "hi") of an elder's question so AI replies
 * follow the spoken language even when the app UI or browser SpeechRecognition is "en".
 * Priority: Sarvam STT lang (unless "en" conflicts with Tamil/Hindi text) ->
 * Tamil/Devanagari script via lib/engine.ts -> romanised Tanglish/Hinglish markers -> fallback.
 */
import { detectScriptLang } from "@/lib/engine";
import { normalize } from "@/lib/normalize";
import type { Lang } from "@/lib/types";

// All Tanglish / Hinglish words matched on normalized lowercase tokens.
const TAMIL_ROMAN_MARKERS = new Set([
  "eppadi",
  "epdi",
  "enna",
  "ennai",
  "maathanum",
  "maathanam",
  "maathu",
  "maatha",
  "maathunga",
  "pannanum",
  "pannuvathu",
  "pannradhu",
  "panradhu",
  "pannunga",
  "pannu",
  "seivathu",
  "seyyanum",
  "seiyanum",
  "venum",
  "venam",
  "vendam",
  "vendum",
  "illa",
  "illai",
  "sollu",
  "sollunga",
  "enga",
  "enge",
  "irukku",
  "iruku",
  "irundhu",
  "ennoda",
  "naan",
  "nan",
  "unga",
  "eppo",
  "yen",
  "theriyala",
  "theriyum",
  "mudiyala",
  "kekkaranga",
  "kaasu",
  "panam",
  "kattanum",
  "kodukkanum",
  "podanum",
  "podunga",
  "poganum",
  "vaanganum",
]);

// Strong Tanglish markers: a single hit clearly identifies Tamil speech in Latin letters.
const STRONG_TAMIL_MARKERS = new Set([
  "eppadi",
  "epdi",
  "maathanum",
  "maathanam",
  "maathu",
  "maatha",
  "maathunga",
  "pannanum",
  "pannuvathu",
  "pannradhu",
  "panradhu",
  "pannunga",
  "pannu",
  "seivathu",
  "seyyanum",
  "seiyanum",
  "venum",
  "venam",
  "vendam",
  "vendum",
  "sollunga",
  "ennoda",
  "theriyala",
  "theriyum",
  "mudiyala",
  "kekkaranga",
  "irundhu",
  "kattanum",
  "kodukkanum",
  "podanum",
  "podunga",
  "poganum",
  "vaanganum",
]);

const HINDI_ROMAN_MARKERS = new Set([
  "kaise",
  "kya",
  "karna",
  "karu",
  "karun",
  "karein",
  "karo",
  "badalna",
  "badal",
  "chahiye",
  "chahta",
  "chahti",
  "nahi",
  "nahin",
  "kahan",
  "kidhar",
  "batao",
  "bataiye",
  "mujhe",
  "mera",
  "meri",
  "mujhko",
  "hai",
  "hain",
  "kaun",
  "kab",
  "kyun",
  "paisa",
  "paise",
  "bhejna",
  "dabana",
  "dabaye",
  "kholna",
  "wapas",
  "jaana",
]);

// Strong Hinglish markers: a single hit clearly identifies Hindi speech in Latin letters.
const STRONG_HINDI_MARKERS = new Set([
  "kaise",
  "karna",
  "karu",
  "karun",
  "karein",
  "karo",
  "badalna",
  "badal",
  "chahiye",
  "chahta",
  "chahti",
  "nahi",
  "nahin",
  "kahan",
  "kidhar",
  "batao",
  "bataiye",
  "mujhe",
  "mujhko",
  "bhejna",
  "dabana",
  "dabaye",
  "kholna",
]);

/** Detects Tamil or Hindi from native script or romanised Tanglish/Hinglish words. */
function detectTextLang(question: string): Lang | null {
  const scriptLang = detectScriptLang(question);
  if (scriptLang) {
    return scriptLang;
  }

  const norm = normalize(question);
  if (!norm) return null;

  const uniqueWords = new Set(norm.split(" ").filter(Boolean));
  let taHits = 0;
  let taStrong = 0;
  let hiHits = 0;
  let hiStrong = 0;

  for (const word of uniqueWords) {
    if (TAMIL_ROMAN_MARKERS.has(word)) {
      taHits += 1;
      if (STRONG_TAMIL_MARKERS.has(word)) taStrong += 1;
    }
    if (HINDI_ROMAN_MARKERS.has(word)) {
      hiHits += 1;
      if (STRONG_HINDI_MARKERS.has(word)) hiStrong += 1;
    }
  }

  // When both languages hit, higher marker count wins; a tie stays neutral.
  if (taHits > 0 && hiHits > 0) {
    if (taHits > hiHits) return "ta";
    if (hiHits > taHits) return "hi";
    return null;
  }

  if (taStrong >= 1 || taHits >= 2) return "ta";
  if (hiStrong >= 1 || hiHits >= 2) return "hi";
  return null;
}

/**
 * Explicit signal detected from the utterance without falling back to the app language.
 * Priority: script > Tanglish/Hinglish markers > Sarvam language.
 */
export function detectUtteranceLangSignal(
  question: string,
  sttLang: Lang | null = null
): Lang | null {
  const textLang = detectTextLang(question);
  if (textLang) {
    return textLang;
  }

  if (sttLang === "ta" || sttLang === "hi" || sttLang === "en") {
    return sttLang;
  }

  return null;
}

/**
 * Picks the reply language for an utterance.
 * Exact priority: script > Tanglish/Hinglish markers > Sarvam language > app language.
 */
export function detectQuestionLang(
  question: string,
  fallback: Lang,
  sttLang: Lang | null = null
): Lang {
  return detectUtteranceLangSignal(question, sttLang) ?? fallback;
}

/** Reports which signal decided the utterance language (used by Proof mode). */
export function detectUtteranceLangSource(
  question: string,
  sttLang: Lang | null = null
): "sarvam" | "script" | "tanglish" | "hinglish" | "app-pref" {
  if (/[\u0B80-\u0BFF]/.test(question) || /[\u0900-\u097F]/.test(question)) {
    return "script";
  }

  const textLang = detectTextLang(question);
  if (textLang === "ta") return "tanglish";
  if (textLang === "hi") return "hinglish";
  if (sttLang === "ta" || sttLang === "hi" || sttLang === "en") return "sarvam";
  return "app-pref";
}
