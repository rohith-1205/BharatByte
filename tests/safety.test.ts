/**
 * Unit tests for situational scam and safety detection across English, Tamil, and Hindi.
 */
import { describe, expect, it } from "vitest";
import { checkSafety, type SafetyReason } from "@/lib/safety";

describe("checkSafety", () => {
  const riskySentences: Array<{ text: string; reason: SafetyReason }> = [
    // OTP / PIN across 3 languages
    { text: "Someone is asking for my OTP", reason: "otp_pin" },
    { text: "Caller wants me to share my UPI PIN", reason: "otp_pin" },
    { text: "அவர்கள் ஓடிபி கேக்குறாங்க", reason: "otp_pin" },
    { text: "யாரோ பின் சொல்லுங்கள் என்று கேட்கிறார்கள்", reason: "otp_pin" },
    { text: "वह मेरा ओटीपी माँग रहा है", reason: "otp_pin" },
    { text: "पिन बताओ कह रहा है", reason: "otp_pin" },
    { text: "अजनबी ने मुझसे यूपीआई पिन बताने को कहा", reason: "otp_pin" },
    { text: "Caller phone pe OTP batane aur PIN de do bol raha hai", reason: "otp_pin" },

    // Remote app / screen share across 3 languages
    { text: "Caller told me to install AnyDesk", reason: "remote_app" },
    { text: "Customer care wants screen sharing right now", reason: "remote_app" },
    { text: "Someone asked me to download an app", reason: "remote_app" },
    { text: "யாரோ எனிடெஸ்க் நிறுவ சொல்கிறார்கள்", reason: "remote_app" },
    { text: "कोई मुझे एनीडेस्क डाउनलोड करने को बोला", reason: "remote_app" },

    // Money pressure across 3 languages
    { text: "Police will arrest you, send money immediately", reason: "money_pressure" },
    { text: "உடனே பணம் அனுப்பு இல்லைனா அக்கவுண்ட் பிளாக் ஆகும்", reason: "money_pressure" },
    { text: "तुरंत पैसे भेजो नहीं तो खाता ब्लॉक हो जाएगा", reason: "money_pressure" },
  ];

  it("triggers on at least 12 risky situations across English, Tamil, and Hindi", () => {
    expect(riskySentences.length).toBeGreaterThanOrEqual(12);
    for (const item of riskySentences) {
      expect(checkSafety(item.text)).toEqual({
        risky: true,
        reason: item.reason,
      });
    }
  });

  const harmlessSentences = [
    "I need to update my KYC at the bank branch",
    "What is an OTP?",
    "ओटीपी क्या होता है?",
    "I want to download Swiggy app on my phone",
    "I will pay for my food order at the door",
    "Change my Swiggy delivery address to Adyar",
    "முகவரி மாற்ற வேண்டும்",
    "मुझे नया पता सेव करना है",
    "Save address button is at the bottom",
    "मुझे अपने घर का नया पता बताने में मदद चाहिए",
    "व्हाट्सएप पर परिवार के साथ फोटो साझा करने में मदद करो",
    "मेरे स्विगी ऑर्डर का बिल अभी देने की जरूरत नहीं है",
  ];

  it("does not trigger on harmless sentences or single isolated words", () => {
    expect(harmlessSentences.length).toBeGreaterThanOrEqual(8);
    for (const text of harmlessSentences) {
      expect(checkSafety(text)).toEqual({
        risky: false,
        reason: null,
      });
    }
  });
});
