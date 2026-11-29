/**
 * Deterministic situational safety rules written in code.
 * Triggers ONLY when risky combinations appear together (never on a single isolated word).
 */
import { normalize } from "@/lib/normalize";

export type SafetyReason = "otp_pin" | "remote_app" | "money_pressure";

export interface SafetyResult {
  risky: boolean;
  reason: SafetyReason | null;
}

const OTP_PIN_TERMS = [
  "otp",
  "pin",
  "mpin",
  "upi pin",
  "atm pin",
  "cvv",
  "passcode",
  "password",
  "ओटीपी",
  "पिन",
  "पासवर्ड",
  "ஓடிபி",
  "பின்",
  "பாஸ்வேர்ட்",
];

const REQUEST_VERBS = [
  "asking",
  "asked",
  "ask",
  "wants",
  "want",
  "share",
  "send",
  "give",
  "tell",
  "enter",
  "kekkaranga",
  "kekkuranga",
  "kekraanga",
  "kekkura",
  "sollu",
  "sollunga",
  "kodunga",
  "கேக்குறாங்க",
  "கேட்கிறார்கள்",
  "கேட்கிறான்",
  "கேட்கிறார்",
  "சொல்லு",
  "சொல்லுங்கள்",
  "கொடு",
  "கொடுங்கள்",
  "பகிர்",
  "maang",
  "maang raha",
  "maang rahi",
  "maang rahe",
  "bolo",
  "batao",
  "batane",
  "dene",
  "de do",
  "bhejo",
  "दो",
  "देने",
  "दे दो",
  "माँग",
  "मांग",
  "माँग रहा",
  "मांग रहा",
  "माँग रहे",
  "मांग रहे",
  "बताओ",
  "बताइए",
  "बताने",
  "साझा करने",
  "भेजो",
  "भेजिए",
  "बोलो",
  "दीजिए",
];

const NAMED_REMOTE_TERMS = [
  "anydesk",
  "teamviewer",
  "quicksupport",
  "quick support",
  "screen share",
  "screen sharing",
  "एनीडेस्क",
  "टीमव्यूअर",
  "स्क्रीन शेयर",
  "எனிடெஸ்க்",
  "திரை பகிர்வு",
];

const REMOTE_SITUATION_CUES = [
  "caller",
  "someone",
  "stranger",
  "agent",
  "customer care",
  "they",
  "he",
  "she",
  "asked",
  "told",
  "said",
  "wants",
  "install",
  "download",
  "open",
  "use",
  "start",
  "yaaro",
  "koi",
  "kisi ne",
  "bola",
  "kaha",
  "யாரோ",
  "அவர்கள்",
  "நிறுவ",
  "பதிவிறக்க",
  "இன்ஸ்டால்",
  "டவுன்லோட்",
  "कोई",
  "किसी ने",
  "कहा",
  "बोला",
  "डाउनलोड",
  "इंस्टॉल",
];

const GENERIC_INSTALL_APP_TERMS = [
  "install app",
  "install an app",
  "install this app",
  "download app",
  "download an app",
  "download this app",
  "app download",
  "app install",
  "apk",
  "ऐप डाउनलोड",
  "ऐप इंस्टॉल",
  "செயலி பதிவிறக்கம்",
  "ஆப் டவுன்லோட்",
];

const CALLER_OR_PERSON_CUES = [
  "caller",
  "someone",
  "stranger",
  "agent",
  "customer care",
  "he told",
  "she told",
  "they told",
  "he said",
  "she said",
  "they said",
  "asked me",
  "yaaro",
  "koi",
  "kisi ne",
  "யாரோ",
  "அவர்கள்",
  "कोई",
  "किसी ने",
];

const MONEY_TRANSFER_TERMS = [
  "send money",
  "pay money",
  "transfer money",
  "send rs",
  "pay rs",
  "send rupees",
  "pay rupees",
  "paise bhejo",
  "paise do",
  "paise transfer",
  "पैसे भेजो",
  "पैसे दो",
  "पैसे ट्रांसफर",
  "रुपये भेजो",
  "பணம் அனுப்பு",
  "பணம் அனுப்புங்க",
  "பணம் அனுப்புங்கள்",
  "பணம் கொடு",
  "பணம் கட்ட",
];

const URGENCY_OR_THREAT_TERMS = [
  "now",
  "immediately",
  "right now",
  "urgent",
  "hurry",
  "fast",
  "arrest",
  "police",
  "jail",
  "court",
  "blocked",
  "block",
  "freeze",
  "suspended",
  "turant",
  "abhi",
  "jaldi",
  "तुरंत",
  "अभी",
  "जल्दी",
  "पुलिस",
  "ब्लॉक",
  "गिरफ्तार",
  "உடனே",
  "இப்போதே",
  "போலீஸ்",
  "அரெஸ்ட்",
  "பிளாக்",
  "முடக்க",
];

function includesWordTerm(normalizedText: string, terms: string[]): boolean {
  const padded = ` ${normalizedText} `;
  return terms.some((term) => {
    const normTerm = normalize(term);
    if (!normTerm) return false;
    return padded.includes(` ${normTerm} `);
  });
}

/**
 * Evaluates text against situational scam rules.
 * Never triggers on a single isolated word such as "KYC" or "OTP" alone.
 */
export function checkSafety(text: string): SafetyResult {
  const norm = normalize(text);
  if (!norm) {
    return { risky: false, reason: null };
  }

  // 1. OTP / PIN / password + request verb
  if (
    includesWordTerm(norm, OTP_PIN_TERMS) &&
    includesWordTerm(norm, REQUEST_VERBS)
  ) {
    return { risky: true, reason: "otp_pin" };
  }

  // 2. Remote access / screen sharing with situational cue, or install/download app with a caller/someone
  const hasNamedRemote =
    includesWordTerm(norm, NAMED_REMOTE_TERMS) &&
    includesWordTerm(norm, REMOTE_SITUATION_CUES);
  const hasCallerInstall =
    includesWordTerm(norm, GENERIC_INSTALL_APP_TERMS) &&
    includesWordTerm(norm, CALLER_OR_PERSON_CUES);

  if (hasNamedRemote || hasCallerInstall) {
    return { risky: true, reason: "remote_app" };
  }

  // 3. Money transfer + urgency/threat
  if (
    includesWordTerm(norm, MONEY_TRANSFER_TERMS) &&
    includesWordTerm(norm, URGENCY_OR_THREAT_TERMS)
  ) {
    return { risky: true, reason: "money_pressure" };
  }

  return { risky: false, reason: null };
}
