/**
 * Detects the language ("en" | "ta" | "hi") of an elder's question so AI replies
 * follow the question's language even when the app UI is set to another language.
 * Priority: STT-reported language (from /api/stt) -> Tamil/Devanagari script via
 * lib/engine.ts detectScriptLang -> romanised Tanglish/Hinglish markers (2+ hits) -> fallback.
 */
import { detectScriptLang } from "@/lib/engine";
import { normalize } from "@/lib/normalize";
import type { Lang } from "@/lib/types";

const TAMIL_ROMAN_MARKERS = new Set([
  "eppadi",
  "enna",
  "pannanum",
  "pannuvathu",
  "venum",
  "illa",
  "sollu",
  "enga",
]);

const HINDI_ROMAN_MARKERS = new Set([
  "kaise",
  "kya",
  "karna",
  "karu",
  "chahiye",
  "nahi",
  "kahan",
  "batao",
]);

/**
 * Picks the reply language for a question. Prefers an explicit STT language when
 * provided, else script detection (lib/engine.ts), else 2+ Tanglish/Hinglish
 * markers, else the caller's fallback language.
 */
export function detectQuestionLang(
  question: string,
  fallback: Lang,
  sttLang: Lang | null = null
): Lang {
  if (sttLang === "en" || sttLang === "ta" || sttLang === "hi") {
    return sttLang;
  }

  const scriptLang = detectScriptLang(question);
  if (scriptLang) {
    return scriptLang;
  }

  const norm = normalize(question);
  if (!norm) return fallback;

  const uniqueWords = new Set(norm.split(" ").filter(Boolean));
  let taHits = 0;
  let hiHits = 0;

  for (const word of uniqueWords) {
    if (TAMIL_ROMAN_MARKERS.has(word)) taHits += 1;
    if (HINDI_ROMAN_MARKERS.has(word)) hiHits += 1;
  }

  if (taHits >= 2 && taHits > hiHits) return "ta";
  if (hiHits >= 2 && hiHits > taHits) return "hi";
  return fallback;
}
