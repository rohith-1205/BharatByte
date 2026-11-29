/**
 * Localized reply strings for BharatByte's voice engine in English, Tamil, and Hindi.
 * Native Tamil and Hindi strings should be reviewed by a native speaker.
 */
import type { Lang, LocalText, ScreenName } from "@/lib/types";
import type { SafetyReason } from "@/lib/safety";

export const MESSAGES = {
  retryLowConfidence: {
    en: "Sorry, I didn't catch that. Please say it again, a little closer to the phone.",
    ta: "மன்னிக்கவும், எனக்குச் சரியாகக் கேட்கவில்லை. போனுக்கு அருகில் நின்று மீண்டும் சொல்லுங்கள்.",
    hi: "माफ़ कीजिए, मैं ठीक से सुन नहीं पाया। कृपया फोन के थोड़ा पास आकर फिर से बोलें।",
  },
  safetyBase: {
    en: "Stop. Don't share your OTP or PIN with anyone. If you've already shared it or lost money, call 1930 to report it.",
    ta: "நிறுத்துங்கள். உங்கள் OTP அல்லது PIN ஐ யாரிடமும் பகிராதீர்கள். ஏற்கனவே பகிர்ந்திருந்தாலோ பணம் போயிருந்தாலோ, 1930 என்ற எண்ணுக்கு உடனே புகார் அளியுங்கள்.",
    hi: "रुकिए। अपना OTP या PIN किसी के साथ साझा न करें। अगर आपने पहले ही बता दिया है या पैसे कट गए हैं, तो रिपोर्ट करने के लिए 1930 पर कॉल करें।",
  },
  safetyExtraRemoteApp: {
    en: "Never install apps a caller asks you to.",
    ta: "போனில் பேசுபவர் சொல்லும் செயலிகளை ஒருபோதும் நிறுவாதீர்கள்.",
    hi: "कॉल करने वाले के कहने पर कोई भी ऐप कभी इंस्टॉल न करें।",
  },
  safetyExtraMoneyPressure: {
    en: "Real officials never ask for money on a call.",
    ta: "உண்மையான அதிகாரிகள் ஒருபோதும் போனில் பணம் கேட்க மாட்டார்கள்.",
    hi: "असली अधिकारी कभी भी फोन पर पैसे नहीं माँगते।",
  },
  successDone: {
    en: "Well done! You did it yourself.",
    ta: "அருமை! நீங்களே வெற்றிகரமாக முடித்துவிட்டீர்கள்.",
    hi: "शाबाश! आपने खुद यह काम पूरा कर लिया।",
  },
  stuckPrompt: {
    en: "What do you see on the screen now? Tell me the words on the buttons.",
    ta: "இப்போது திரையில் என்ன தெரிகிறது? பொத்தான்களில் உள்ள வார்த்தைகளைச் சொல்லுங்கள்.",
    hi: "अभी स्क्रीन पर क्या दिख रहा है? बटन पर लिखे शब्द मुझे बताएँ।",
  },
  handoffMessage: {
    en: "Let's ask your family for a quick hand. I can help you draft a WhatsApp message to send them.",
    ta: "குடும்பத்தினரின் உதவியைக் கேட்கலாம். அவர்களுக்கு அனுப்ப ஒரு WhatsApp செய்தி தயார் செய்ய உதவுகிறேன்.",
    hi: "चलिए परिवार से थोड़ी मदद लेते हैं। मैं उन्हें भेजने के लिए एक व्हाट्सऐप संदेश लिखने में मदद कर सकता हूँ।",
  },
  idleClarify: {
    en: "I can help you change your Swiggy address. Is that what you need?",
    ta: "உங்கள் Swiggy முகவரியை மாற்ற நான் உதவ முடியும். அதுதானே உங்களுக்கு வேண்டும்?",
    hi: "मैं आपका Swiggy पता बदलने में मदद कर सकता हूँ। क्या आपको यही करना है?",
  },
  screenMismatchClarify: {
    en: "I couldn't match that screen yet. Can you read one or two button names at the top or bottom?",
    ta: "அந்தத் திரையை இன்னும் அடையாளம் காண முடியவில்லை. மேல் அல்லது கீழ் உள்ள ஒன்று அல்லது இரண்டு பொத்தான் பெயர்களைப் படிக்க முடியுமா?",
    hi: "मैं अभी वह स्क्रीन पहचान नहीं पाया। क्या आप ऊपर या नीचे लिखे एक-दो बटन के नाम पढ़ सकते हैं?",
  },
  screenMismatchHandoff: {
    en: "This screen looks quite different. Would you like to message your family on WhatsApp so they can help?",
    ta: "இந்தத் திரை மிகவும் வித்தியாசமாகத் தெரிகிறது. உங்கள் குடும்பத்தினருக்கு WhatsApp செய்தி அனுப்பி உதவி கேட்கலாமா?",
    hi: "यह स्क्रीन काफी अलग दिख रही है। क्या आप मदद के लिए अपने परिवार को व्हाट्सऐप संदेश भेजना चाहेंगे?",
  },
} satisfies Record<string, LocalText>;

export const SCREEN_NAMES: Record<ScreenName, LocalText> = {
  swiggy_home: {
    en: "Swiggy home screen",
    ta: "Swiggy முகப்புத் திரை",
    hi: "Swiggy होम स्क्रीन",
  },
  address_list: {
    en: "saved addresses screen",
    ta: "சேமித்த முகவரிகள் திரை",
    hi: "सहेजे गए पते वाली स्क्रीन",
  },
  address_form: {
    en: "address form screen",
    ta: "முகவரி படிவத் திரை",
    hi: "पता भरने वाली स्क्रीन",
  },
  saved: {
    en: "saved confirmation screen",
    ta: "முகவரி சேமித்த திரை",
    hi: "पता सेव होने वाली स्क्रीन",
  },
};

/**
 * Formats the full safety warning message for a given language and scam reason.
 */
export function formatSafetyReply(lang: Lang, reason: SafetyReason | null): string {
  const base = MESSAGES.safetyBase[lang];
  if (reason === "remote_app") {
    return `${base} ${MESSAGES.safetyExtraRemoteApp[lang]}`;
  }
  if (reason === "money_pressure") {
    return `${base} ${MESSAGES.safetyExtraMoneyPressure[lang]}`;
  }
  return base;
}

/**
 * Formats the screen-recovery confirmation line followed by the step's instruction.
 */
export function formatScreenConfirmReply(
  lang: Lang,
  screen: ScreenName,
  stepInstruction: string
): string {
  const screenName = SCREEN_NAMES[screen][lang];
  if (lang === "ta") {
    return `புரிந்தது, நீங்கள் இப்போது ${screenName}யில் இருக்கிறீர்கள். ${stepInstruction}`;
  }
  if (lang === "hi") {
    return `समझ गया, आप अभी ${screenName} पर हैं। ${stepInstruction}`;
  }
  return `Got it, you are on the ${screenName}. ${stepInstruction}`;
}
