/**
 * Rule-based multilingual intent and screen-recovery matcher.
 * Supports English, Tamil (தமிழ் & Tanglish), and Hindi (हिन्दी & Hinglish)
 * with zero API keys required.
 */
import type { MatchResult, VoiceIntent } from "./types";

interface IntentRule {
  intent: VoiceIntent;
  keywords: string[];
}

const INTENT_RULES: IntentRule[] = [
  {
    intent: "scam_help",
    keywords: [
      "scam",
      "fraud",
      "caller",
      "suspicious",
      "fake",
      "dhokha",
      "mosadi",
      "ஏமாற்று",
      "மோசடி",
      "धोखा",
    ],
  },
  {
    intent: "draft_whatsapp",
    keywords: [
      "whatsapp",
      "message family",
      "tell daughter",
      "tell son",
      "send to family",
      "family message",
      "draft message",
      "whatsapp bhejo",
      "parivar",
      "beta",
      "beti",
      "family ku",
      "magal",
      "magan",
      "வாட்ஸ்அப்",
      "குடும்பம்",
      "व्हाट्सऐप",
      "परिवार",
    ],
  },
  {
    intent: "recover_popup",
    keywords: [
      "popup",
      "pop up",
      " ad ",
      "ad popup",
      "ad came",
      "ad aa",
      "offer",
      "banner",
      "swiggy one",
      "close x",
      "close button",
      "vilambaram",
      "விளம்பரம்",
      "विज्ञापन",
      "ऑफर",
    ],
  },
  {
    intent: "recover_cart",
    keywords: [
      "cart",
      "checkout",
      "basket",
      "wrong tab",
      "bill page",
      "कार्ट",
      "கார்ட்",
    ],
  },
  {
    intent: "recover_gps",
    keywords: [
      "gps",
      "location permission",
      "allow location",
      "turn on location",
      "லோக்கேஷன்",
      "लोकेशन",
    ],
  },
  {
    intent: "screen_different",
    keywords: [
      "screen looks different",
      "looks different",
      "different screen",
      "not matching",
      "stuck",
      "confused",
      "something else",
      "vera screen",
      "vera maari",
      "theriyala",
      "kuzhappam",
      "screen alag",
      "alag screen",
      "kuch aur",
      "samajh nahi",
      "வேற திரை",
      "வேறு மாதிரி",
      "अलग दिख",
      "समझ नहीं",
    ],
  },
  {
    intent: "repeat_step",
    keywords: [
      "repeat",
      "again",
      "say again",
      "didn't hear",
      "slowly",
      "thirumba",
      "marubadiyum",
      "phir se",
      "dobara",
      "மீண்டும்",
      "திரும்ப",
      "फिर से",
      "दोबारा",
    ],
  },
  {
    intent: "prev_step",
    keywords: [
      "back",
      "previous",
      "go back",
      "piche",
      "peeche",
      "pinnadi",
      "pinnaadi",
      "முந்தைய",
      "பின்னால்",
      "पीछे",
      "पिछला",
    ],
  },
  {
    intent: "next_step",
    keywords: [
      "next",
      "done",
      "finished",
      "tapped",
      "clicked",
      "okay",
      "ok",
      "aachu",
      "mudinjidhu",
      "adutha",
      "ho gaya",
      "kar diya",
      "agla",
      "aage",
      "அடுத்து",
      "முடிந்தது",
      "ஆச்சு",
      "अगला",
      "हो गया",
    ],
  },
  {
    intent: "start_flow",
    keywords: [
      "change address",
      "delivery address",
      "new address",
      "swiggy",
      "address maathanum",
      "address mathanum",
      "address badalna",
      "pata badalna",
      "முகவரி மாற்ற",
      "पता बदल",
      "help me",
      "start",
    ],
  },
];

const ADDRESS_CUE_REGEX =
  /(?:new\s*address\s*(?:is|to)|address\s*(?:is|to)|deliver\s*to|change\s*(?:address\s*)?to|pata\s*hai|mugavari)\s*[:,-]?\s*(.+)$/i;

/**
 * Matches spoken or typed English, Tamil, Hindi, or mixed utterances
 * to a deterministic UI intent without needing an LLM.
 */
export function matchVoiceInput(rawInput: string): MatchResult {
  const cleaned = rawInput.trim();
  if (!cleaned) {
    return { intent: "unknown", confidence: "low", matchedKeywords: [] };
  }

  const normalized = ` ${cleaned.toLowerCase()} `;

  for (const rule of INTENT_RULES) {
    if (rule.intent === "start_flow") {
      const addressMatch = cleaned.match(ADDRESS_CUE_REGEX);
      if (addressMatch?.[1] && addressMatch[1].trim().length >= 4) {
        return {
          intent: "set_address",
          confidence: "medium",
          matchedKeywords: ["address_phrase"],
          extractedAddress: addressMatch[1].trim(),
        };
      }
    }

    const hits = rule.keywords.filter((kw) => normalized.includes(kw));
    if (hits.length > 0) {
      return {
        intent: rule.intent,
        confidence: "high",
        matchedKeywords: hits,
      };
    }
  }

  return {
    intent: "unknown",
    confidence: "low",
    matchedKeywords: [],
  };
}
