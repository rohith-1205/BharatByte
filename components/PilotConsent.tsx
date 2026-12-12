/**
 * Multilingual Pilot Test Consent modal.
 * Explains in the user's chosen language what is measured (completion, time,
 * stuck/recovery counts, commands used), says honestly that a speech service turns
 * the voice into text (no recording is kept, no name is written down), that no real
 * money, OTP or account is ever used, and that they can stop at any time.
 */
"use client";

import { Check, ShieldCheck, X } from "lucide-react";
import type { Lang, LocalText } from "@/lib/types";

interface PilotConsentProps {
  isOpen: boolean;
  lang: Lang;
  onAgree: () => void;
  onDecline: () => void;
}

const CONSENT_COPY: Record<
  string,
  LocalText
> = {
  title: {
    en: "Pilot Study Consent",
    ta: "பயனர் சோதனை சம்மதம்",
    hi: "पायलट परीक्षण सहमति",
  },
  measure: {
    en: "To improve BharatByte, we count only: whether the task finished, time taken, stuck and recovery counts, and which helper buttons or voice commands were used.",
    ta: "BharatByte-ஐ மேம்படுத்த, இவற்றை மட்டுமே கணக்கிடுவோம்: பணி முடிந்ததா, எடுத்த நேரம், தடுமாற்றம் மற்றும் மீண்ட எண்ணிக்கை, பயன்படுத்திய கட்டளைகள்.",
    hi: "BharatByte को बेहतर बनाने के लिए हम केवल यह गिनते हैं: काम पूरा हुआ या नहीं, लगा समय, अटकने और संभलने की संख्या, और इस्तेमाल किए गए कमांड।",
  },
  privacy: {
    en: "Your voice is turned into text by a speech service. We don't keep any recording, and we don't write down your name. You can stop at any time.",
    ta: "உங்கள் குரல் ஒரு பேச்சு சேவை மூலம் எழுத்தாக மாற்றப்படுகிறது. எந்தப் பதிவையும் நாங்கள் வைத்துக்கொள்வதில்லை, உங்கள் பெயரை எழுதுவதில்லை. நீங்கள் எப்போது வேண்டுமானாலும் நிறுத்தலாம்.",
    hi: "आपकी आवाज़ को एक स्पीच सेवा टेक्स्ट में बदलती है। हम कोई रिकॉर्डिंग नहीं रखते, और आपका नाम नहीं लिखते। आप कभी भी रोक सकते हैं।",
  },
  noRealMoney: {
    en: "No real money, OTP or account is ever used.",
    ta: "உண்மையான பணம், OTP அல்லது கணக்கு எதுவும் ஒருபோதும் பயன்படுத்தப்படாது.",
    hi: "कभी भी असली पैसा, OTP या खाता इस्तेमाल नहीं होता।",
  },
};

export function PilotConsent({
  isOpen,
  lang,
  onAgree,
  onDecline,
}: PilotConsentProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={CONSENT_COPY.title[lang]}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
    >
      <div className="max-h-[92dvh] overscroll-contain w-full max-w-xl space-y-5 overflow-y-auto rounded-card border border-line bg-page p-6 text-ink shadow-soft">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
          <h2 className="font-display text-[28px] font-bold text-primary">
            {CONSENT_COPY.title[lang]}
          </h2>
        </div>

        <div className="space-y-3 rounded-control border border-primary/15 bg-surface p-4 text-[20px] leading-relaxed">
          <p className="font-medium">{CONSENT_COPY.measure[lang]}</p>
          <p className="font-bold text-primary">{CONSENT_COPY.privacy[lang]}</p>
          <p className="font-medium text-success-ink">
            {CONSENT_COPY.noRealMoney[lang]}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={onAgree}
            className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[20px] font-bold text-white shadow-soft hover:bg-primary-hover"
          >
            <Check className="h-6 w-6" aria-hidden="true" />
            <span>I agree</span>
          </button>

          <button
            type="button"
            onClick={onDecline}
            className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control border border-primary/30 bg-surface px-5 py-3 text-[20px] font-bold text-ink"
          >
            <X className="h-6 w-6" aria-hidden="true" />
            <span>No thanks</span>
          </button>
        </div>
      </div>
    </div>
  );
}
