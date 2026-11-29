/**
 * WhatsApp family message drafter.
 * Creates safe, clear draft messages and wa.me share links without storing
 * or transmitting OTPs, PINs, or 4-8 digit numbers.
 */
import { redactSensitiveNumbers } from "./redact";
import type { LanguageCode } from "./types";

export type WhatsAppDraftReason = "address_updated" | "need_help" | "scam_alert";

export interface WhatsAppDraft {
  message: string;
  waLink: string;
  hadRedaction: boolean;
}

/**
 * Builds a localized WhatsApp draft message for family members and returns
 * a standard wa.me URL that opens WhatsApp with pre-filled text for review.
 */
export function buildWhatsAppFamilyDraft(params: {
  language: LanguageCode;
  reason: WhatsAppDraftReason;
  addressLabel?: string;
}): WhatsAppDraft {
  const { language, reason, addressLabel } = params;
  const rawLabel = addressLabel?.trim() || "my new delivery address";
  const { sanitized: safeLabel, hadRedaction } = redactSensitiveNumbers(rawLabel);

  let message = "";

  if (reason === "scam_alert") {
    if (language === "ta") {
      message =
        "வணக்கம்! Swiggy முகவரி மாற்றும்போது சந்தேகத்திற்கிடமான OTP / பணம் கேட்கும் செய்தி வந்தது. நான் எதையும் பகிரவில்லை. தயவுசெய்து எனக்கு அழைக்கவும்.";
    } else if (language === "hi") {
      message =
        "नमस्ते! Swiggy पर पता बदलते समय एक संदिग्ध पॉपअप या कॉल ने OTP / पैसे मांगे। मैंने कुछ भी साझा नहीं किया। कृपया मुझे कॉल करें।";
    } else {
      message =
        "Hi family, while updating my Swiggy address I saw a suspicious popup/call asking for an OTP or money. I did not share anything. Please call me when free.";
    }
  } else if (reason === "need_help") {
    if (language === "ta") {
      message =
        "வணக்கம்! என் Swiggy டெலிவரி முகவரியை மாற்ற முயற்சிக்கிறேன், திரை வேறு மாதிரி தெரிகிறது. நேரம் கிடைக்கும்போது அழைக்க முடியுமா?";
    } else if (language === "hi") {
      message =
        "नमस्ते! मैं Swiggy पर अपना डिलीवरी पता बदलने की कोशिश कर रहा/रही हूँ, लेकिन स्क्रीन अलग दिख रही है। कृपया समय मिलने पर कॉल करें।";
    } else {
      message =
        "Hi family, I am trying to change my Swiggy delivery address and the screen looks unfamiliar. Could you please call me to double check?";
    }
  } else {
    if (language === "ta") {
      message = `வணக்கம்! என் Swiggy டெலிவரி முகவரியை (${safeLabel}) எனப் பாதுகாப்பாக மாற்றிவிட்டேன். தகவல் தெரிவிக்கவே இந்தச் செய்தி!`;
    } else if (language === "hi") {
      message = `नमस्ते! मैंने अपना Swiggy डिलीवरी पता सुरक्षित रूप से (${safeLabel}) पर बदल दिया है। बस आपको बताने के लिए संदेश भेजा है!`;
    } else {
      message = `Hi family! I safely updated my Swiggy delivery address to "${safeLabel}" using BharatByte. Just letting you know!`;
    }
  }

  const waLink = `https://wa.me/?text=${encodeURIComponent(message)}`;
  return { message, waLink, hadRedaction };
}
