/**
 * Deterministic safety & scam detection rules written strictly in code.
 * Evaluates user speech/text and simulated screen states for OTP/PIN,
 * screen-sharing, fake cashback/KYC, and payment-for-address scams.
 */
import type { SafetyAlert, SafetyRuleId, SimulatedScreenId } from "./types";

interface RuleDefinition {
  ruleId: SafetyRuleId;
  keywords: string[];
  title: SafetyAlert["title"];
  warning: SafetyAlert["warning"];
  actionTip: SafetyAlert["actionTip"];
}

const SAFETY_RULES: RuleDefinition[] = [
  {
    ruleId: "OTP_PIN_SCAM",
    keywords: [
      "otp",
      "o t p",
      "pin",
      "mpin",
      "upi pin",
      "atm pin",
      "cvv",
      "passcode",
      "password",
      "secret code",
      "4 digit",
      "6 digit",
      "ओटीपी",
      "पिन",
      "पासवर्ड",
      "ஓடிபி",
      "பின்",
      "ரகசிய எண்",
    ],
    title: {
      en: "Scam Warning: Never Share OTP or PIN!",
      ta: "மோசடி எச்சரிக்கை: OTP அல்லது PIN பகிராதீர்கள்!",
      hi: "धोखाधड़ी चेतावनी: कभी भी ओटीपी या पिन न बताएँ!",
    },
    warning: {
      en: "Changing a Swiggy delivery address NEVER needs an OTP, PIN, or secret code. If someone on a call or popup asks for one, it is a scam.",
      ta: "Swiggy முகவரி மாற்ற OTP அல்லது PIN எப்போதும் தேவையில்லை. யாராவது கேட்டால் அது மோசடி ஆகும்.",
      hi: "स्विगी पर पता बदलने के लिए कभी ओटीपी या पिन की जरूरत नहीं होती। अगर कोई मांगे तो वह धोखाधड़ी है।",
    },
    actionTip: {
      en: "Close the popup or hang up now. Tap below to alert your family on WhatsApp.",
      ta: "உடனே அழைப்பைத் துண்டிக்கவும் அல்லது பெட்டியை மூடவும். குடும்பத்திற்கு WhatsApp செய்யலாம்.",
      hi: "तुरंत कॉल काटें या पॉपअप बंद करें। नीचे दबाकर परिवार को व्हाट्सऐप पर बताएँ।",
    },
  },
  {
    ruleId: "SCREEN_SHARE_SCAM",
    keywords: [
      "anydesk",
      "teamviewer",
      "quicksupport",
      "rustdesk",
      "screen share",
      "share screen",
      "remote access",
      "support app",
      "apk",
      "स्क्रीन शेयर",
      "திரை பகிர்வு",
    ],
    title: {
      en: "Scam Warning: Do Not Share Your Screen!",
      ta: "மோசடி எச்சரிக்கை: திரையைப் பகிராதீர்கள்!",
      hi: "धोखाधड़ी चेतावनी: अपनी स्क्रीन शेयर न करें!",
    },
    warning: {
      en: "Never install screen-sharing apps like AnyDesk or TeamViewer for 'customer care'. Strangers can steal money from your bank.",
      ta: "AnyDesk அல்லது TeamViewer போன்ற செயலிகளை யாரும் சொன்னாலும் நிறுவாதீர்கள்.",
      hi: "किसी के कहने पर AnyDesk या TeamViewer जैसा ऐप न डालें। इससे बैंक से पैसे चोरी हो सकते हैं।",
    },
    actionTip: {
      en: "Hang up immediately and call a trusted family member.",
      ta: "உடனே போனை வைத்துவிட்டு குடும்பத்தினரை அழைக்கவும்.",
      hi: "तुरंत फोन काटें और अपने परिवार के किसी सदस्य को कॉल करें।",
    },
  },
  {
    ruleId: "PAYMENT_FOR_ADDRESS_SCAM",
    keywords: [
      "pay ₹1",
      "pay rs 1",
      "pay 1 rupee",
      "pay money",
      "card number",
      "debit card",
      "credit card",
      "bank account",
      "scan qr",
      "qr code",
      "collect request",
      "upi request",
      "पैसा मांग",
      "पैसे भेज",
      "कार्ड नंबर",
      "பணம் கேட்க",
      "கார்டு எண்",
    ],
    title: {
      en: "Scam Warning: Address Change Is Free!",
      ta: "மோசடி எச்சரிக்கை: முகவரி மாற்றம் இலவசம்!",
      hi: "धोखाधड़ी चेतावनी: पता बदलना बिल्कुल मुफ्त है!",
    },
    warning: {
      en: "You NEVER need to pay ₹1, scan a QR code, or enter bank/card details just to change a delivery address.",
      ta: "முகவரி மாற்ற ₹1 கூட கட்ட வேண்டாம். QR ஸ்கேன் செய்யவோ கார்டு எண் கொடுக்கவோ வேண்டாம்.",
      hi: "पता बदलने के लिए 1 रुपये भी देने, QR कोड स्कैन करने या कार्ड नंबर डालने की जरूरत नहीं है।",
    },
    actionTip: {
      en: "Decline any payment request and close the screen.",
      ta: "எந்தப் பணக் கோரிக்கையையும் ஏற்காதீர்கள்.",
      hi: "किसी भी पेमेंट को मना करें और स्क्रीन बंद करें।",
    },
  },
  {
    ruleId: "SUSPICIOUS_LINK_SCAM",
    keywords: [
      "cashback",
      "lottery",
      "prize",
      "won ₹",
      "won rs",
      "free 500",
      "kyc",
      "account block",
      "account suspend",
      "click link",
      "whatsapp link",
      "इनाम",
      "लॉटरी",
      "कैशबैक",
      "பரிசு",
      "லொட்டரி",
      "கேஷ்பேக்",
    ],
    title: {
      en: "Scam Warning: Suspicious Offer or Link!",
      ta: "மோசடி எச்சரிக்கை: சந்தேகத்திற்கிடமான இணைப்பு!",
      hi: "धोखाधड़ी चेतावनी: संदिग्ध इनाम या लिंक!",
    },
    warning: {
      en: "Popups claiming you won cashback, a prize, or 'KYC blocked' are fake traps. Do not tap unknown links.",
      ta: "பரிசு, கேஷ்பேக் அல்லது KYC முடக்கம் என்று வரும் செய்திகள் பொய்யானவை. இணைப்புகளைத் தட்டாதீர்கள்.",
      hi: "इनाम, कैशबैक या केवाईसी बंद होने वाले संदेश नकली होते हैं। किसी अनजान लिंक पर न दबाएँ।",
    },
    actionTip: {
      en: "Close the popup and continue safely, or alert your family.",
      ta: "அந்தப் பெட்டியை மூடிவிட்டு பாதுகாப்பாகத் தொடரவும்.",
      hi: "उस बॉक्स को बंद करें या परिवार को बताएँ।",
    },
  },
];

/**
 * Evaluates user input and simulated screen state against fixed code safety rules.
 * Always runs locally and deterministically before any optional AI enhancement.
 */
export function evaluateSafetyRules(
  userInput: string,
  screenId?: SimulatedScreenId
): SafetyAlert {
  if (screenId === "scam_popup") {
    const otpRule = SAFETY_RULES[0];
    return {
      isSafe: false,
      ruleId: otpRule.ruleId,
      title: otpRule.title,
      warning: otpRule.warning,
      actionTip: otpRule.actionTip,
      matchedTerm: "simulated scam popup",
    };
  }

  const normalized = userInput.toLowerCase().trim();
  if (!normalized) {
    return { isSafe: true };
  }

  for (const rule of SAFETY_RULES) {
    for (const kw of rule.keywords) {
      if (normalized.includes(kw)) {
        return {
          isSafe: false,
          ruleId: rule.ruleId,
          title: rule.title,
          warning: rule.warning,
          actionTip: rule.actionTip,
          matchedTerm: kw,
        };
      }
    }
  }

  return { isSafe: true };
}
