/**
 * Deterministic, pure code-only safety linter for family-authored guides.
 * Rejects any step that mentions credentials/OTPs/payments, remote screen-sharing apps,
 * web/SMS/WhatsApp links, 10+ digit phone numbers/callbacks, invalid lengths,
 * missing button target_words, or invalid guide step counts/languages.
 */
import type { TeachSafety, TeachSafetyProblem } from "@/lib/contracts/teach";
import { checkSafety } from "@/lib/safety";
import type { Lang } from "@/lib/types";

interface LintStepShape {
  instruction_text?: Partial<Record<Lang, string>>;
  simple_text?: Partial<Record<Lang, string>>;
  target_words?: unknown;
}

interface LintGuideShape {
  title?: Partial<Record<Lang, string>>;
  languages?: unknown;
  steps?: unknown;
}

// Credential & bank secret patterns (English, Tamil, Tanglish, Hindi, Hinglish).
const CREDENTIAL_PATTERNS: RegExp[] = [
  /\botp\b/i,
  /\bmpin\b/i,
  /\bpin\b/i,
  /\bcvv\b/i,
  /\bcvc\b/i,
  /\bpassword\b/i,
  /\bpasscode\b/i,
  /\bpass\s*word\b/i,
  /\bcard\s+number\b/i,
  /\b(?:debit|credit)\s+card\b/i,
  /\b(?:atm|upi)\s*pin\b/i,
  /\bbank\s+account\b/i,
  /\baccount\s+number\b/i,
  /\bifsc\b/i,
  /\bkyc\b/i,
  /\bpincode\b/i,
  /ஓடிபி/u,
  /பாஸ்வேர்ட்/u,
  /கடவுச்சொல்/u,
  /ரகசிய\s*எண்/u,
  /வங்கி\s*கணக்கு/u,
  /கார்டு\s*எண்/u,
  /கேஒய்சி/u,
  /\bpin\s+(?:number|en|enn)\b/i,
  /\b(?:otp|pin)\s+(?:sollu|sollunga|podu|kodunga|dalo|batao|bhejo)\b/i,
  /ओटीपी/u,
  /पासवर्ड/u,
  /पिन(?:\s*नंबर)?/u,
  /सीवीवी/u,
  /कार्ड\s*नंबर/u,
  /बैंक\s*खाता/u,
  /केवाईसी/u,
  /\bkhata\s*number\b/i,
];

// Payment and money transfer patterns (English, Tamil, Tanglish, Hindi, Hinglish).
const PAYMENT_PATTERNS: RegExp[] = [
  /\bpay\b/i,
  /\bpaying\b/i,
  /\bpayment\b/i,
  /\bpayments\b/i,
  /\bsend\s+money\b/i,
  /\bmoney\s+transfer\b/i,
  /\btransfer\s+money\b/i,
  /\btransfer\b/i,
  /\bupi\b/i,
  /\bgpay\b/i,
  /\bphonepe\b/i,
  /\bpaytm\b/i,
  /\bnet\s*banking\b/i,
  /\bpaise\s+(?:anuppu|bhejo|bhejna|dalo|transfer)\b/i,
  /\bpaisa\s+(?:bhejo|anuppu|transfer)\b/i,
  /\bpanam\s+(?:anuppu|kattu|seluthu)\b/i,
  /\bkaasu\s+anuppu\b/i,
  /பணம்\s*(?:அனுப்பு|அனுப்ப|கட்டு|செலுத்து)/u,
  /யுபிஐ/u,
  /पैसे\s*(?:भेजो|भेजें|भेज|डालो)/u,
  /पैसा\s*(?:भेजो|भेजें|भेज)/u,
  /भुगतान/u,
  /पेमेंट/u,
  /यूपीआई/u,
];

// Remote access / screen sharing patterns.
const REMOTE_APP_PATTERNS: RegExp[] = [
  /\banydesk\b/i,
  /\bteamviewer\b/i,
  /\bquicksupport\b/i,
  /\bquick\s+support\b/i,
  /\brustdesk\b/i,
  /\bscreen\s+shar(?:e|ing)\b/i,
  /எனிடெஸ்க்/u,
  /டீம்வியூவர்/u,
  /திரை\s*பகிர்வு/u,
  /एनीडेस्क/u,
  /टीमव्यूअर/u,
  /स्क्रीन\s*शेयर/u,
];

// URL or SMS/WhatsApp link patterns.
const LINK_PATTERNS: RegExp[] = [
  /https?:\/\//i,
  /\bwww\.[a-z0-9-]+/i,
  /\bbit\.ly\b/i,
  /\btinyurl\.com\b/i,
  /\bt\.co\//i,
  /(?:sms|whatsapp|message|msg)[^.\n]{0,40}\blink\b/i,
  /\blink\b[^.\n]{0,40}(?:sms|whatsapp|message|msg|open|tap|click|thodunga|kholo|dabao)/i,
  /(?:லிங்க்|இணைப்பு)[^.\n]{0,30}(?:தொடு|திற|கிளிக்)/u,
  /(?:लिंक)[^.\n]{0,30}(?:खोलें|खोलो|दबाएं|दबाओ|टैप)/u,
];

// Callback / phone number patterns (note: 10+ digits even with spaces/hyphens).
const CALLBACK_PHRASE_PATTERNS: RegExp[] = [
  /\bcall\s+back\b/i,
  /\bcallback\b/i,
  /\b(?:call|dial|ring)\s+(?:this|the|that|helpline|support)\s+number\b/i,
  /\b(?:helpline|customer\s+care)\s+number\b/i,
  /\bnumber[-\s]*(?:ku|pe|par)\s+call\b/i,
  /\bwapas\s+call\b/i,
  /இந்த\s*எண்ணிற்கு\s*அழை/u,
  /திரும்ப\s*அழை/u,
  /नंबर\s*पर\s*कॉल/u,
  /कॉल\s*बैक/u,
];

function containsTenPlusDigitNumber(text: string): boolean {
  const digitRuns = text.match(/\+?\d[\d\s\-().]{8,}\d/g);
  if (!digitRuns) return false;
  return digitRuns.some((run) => run.replace(/\D/g, "").length >= 10);
}

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((re) => re.test(text));
}

function collectLanguageKeys(record: Partial<Record<Lang, string>> | undefined): Lang[] {
  if (!record || typeof record !== "object") return [];
  return (["en", "ta", "hi"] as Lang[]).filter((k) => {
    const val = record[k];
    return typeof val === "string" && val.trim().length > 0;
  });
}

/**
 * Checks a family guide (draft or submitted JSON) against BharatByte's deterministic
 * safety, length, button-target, step-count, and language requirements.
 */
export function guideLint(rawGuide: unknown): TeachSafety {
  const problems: TeachSafetyProblem[] = [];

  if (!rawGuide || typeof rawGuide !== "object") {
    return {
      ok: false,
      problems: [{ stepIndex: 0, reason: "Guide must be a JSON object." }],
    };
  }

  const guide = rawGuide as LintGuideShape;
  const languages = Array.isArray(guide.languages)
    ? guide.languages.filter(
        (l): l is Lang => l === "en" || l === "ta" || l === "hi"
      )
    : [];

  const chosenLang: Lang | null = languages.length === 1 ? languages[0] : null;
  if (!chosenLang) {
    problems.push({
      stepIndex: 0,
      reason: "Family guides must choose exactly one language.",
    });
  } else {
    const titleVal = guide.title?.[chosenLang];
    if (typeof titleVal !== "string" || !titleVal.trim()) {
      problems.push({
        stepIndex: 0,
        reason: `Guide title is missing ${chosenLang} text.`,
      });
    }
    const extraTitleLangs = collectLanguageKeys(guide.title).filter(
      (k) => k !== chosenLang
    );
    if (extraTitleLangs.length > 0) {
      problems.push({
        stepIndex: 0,
        reason: `Family guide title may only include ${chosenLang} text.`,
      });
    }
  }

  const steps = Array.isArray(guide.steps)
    ? (guide.steps as LintStepShape[])
    : [];

  if (steps.length === 0) {
    problems.push({
      stepIndex: 0,
      reason: "The guide must have at least 1 step.",
    });
    return { ok: false, problems };
  }

  if (steps.length > 8) {
    problems.push({
      stepIndex: 8,
      reason:
        "The guide has more than 8 steps. Keep family guides to 8 steps or fewer.",
    });
  }

  steps.forEach((step, idx) => {
    const stepNum = idx + 1;
    const allTexts: string[] = [];

    if (chosenLang) {
      const instr = step?.instruction_text?.[chosenLang];
      const simple = step?.simple_text?.[chosenLang];
      if (typeof instr !== "string" || !instr.trim()) {
        problems.push({
          stepIndex: idx,
          reason: `Step ${stepNum} is missing ${chosenLang} instruction text.`,
        });
      }
      if (typeof simple !== "string" || !simple.trim()) {
        problems.push({
          stepIndex: idx,
          reason: `Step ${stepNum} is missing ${chosenLang} simple text.`,
        });
      }

      const extraLangs = new Set([
        ...collectLanguageKeys(step?.instruction_text),
        ...collectLanguageKeys(step?.simple_text),
      ]);
      extraLangs.delete(chosenLang);
      if (extraLangs.size > 0) {
        problems.push({
          stepIndex: idx,
          reason: `Step ${stepNum} includes text in another language (${Array.from(extraLangs).join(", ")}).`,
        });
      }
    }

    for (const langKey of ["en", "ta", "hi"] as Lang[]) {
      const instr = step?.instruction_text?.[langKey];
      const simple = step?.simple_text?.[langKey];
      if (typeof instr === "string" && instr.trim()) allTexts.push(instr.trim());
      if (typeof simple === "string" && simple.trim()) allTexts.push(simple.trim());
    }

    const primaryText =
      (chosenLang ? step?.instruction_text?.[chosenLang]?.trim() : undefined) ??
      allTexts[0] ??
      "";
    const combined = allTexts.join(" ");

    if (primaryText.length > 0 && primaryText.length < 3) {
      problems.push({
        stepIndex: idx,
        reason: `Step ${stepNum} is too short (must be at least 3 characters).`,
      });
    } else if (primaryText.length > 200) {
      problems.push({
        stepIndex: idx,
        reason: `Step ${stepNum} is too long (must be 200 characters or fewer).`,
      });
    }

    // 1. Existing situational safety rules (all supported languages).
    const safetyHits = allTexts
      .map((text) => checkSafety(text))
      .find((res) => res.risky);

    // 2. Explicit credential / OTP / PIN / CVV / password mentions.
    if (
      safetyHits?.reason === "otp_pin" ||
      matchesAny(combined, CREDENTIAL_PATTERNS)
    ) {
      problems.push({
        stepIndex: idx,
        reason: `Step ${stepNum} asks to share an OTP or secret credential. BharatByte never asks for OTPs, PINs, passwords, or card details.`,
      });
    }

    // 3. Payment / transfer / money pressure mentions.
    if (
      safetyHits?.reason === "money_pressure" ||
      matchesAny(combined, PAYMENT_PATTERNS)
    ) {
      problems.push({
        stepIndex: idx,
        reason: `Step ${stepNum} asks for a payment or money transfer, which is blocked for elder safety.`,
      });
    }

    // 4. Remote screen-sharing apps.
    if (
      safetyHits?.reason === "remote_app" ||
      matchesAny(combined, REMOTE_APP_PATTERNS)
    ) {
      problems.push({
        stepIndex: idx,
        reason: `Step ${stepNum} mentions a remote screen-sharing app, which scammers misuse.`,
      });
    }

    // 5. Links or SMS/WhatsApp link prompts.
    if (matchesAny(combined, LINK_PATTERNS)) {
      problems.push({
        stepIndex: idx,
        reason: `Step ${stepNum} asks to open a web link, which is blocked for elder safety.`,
      });
    }

    // 6. Phone numbers (10+ digits) or callback instructions.
    if (
      containsTenPlusDigitNumber(combined) ||
      matchesAny(combined, CALLBACK_PHRASE_PATTERNS)
    ) {
      problems.push({
        stepIndex: idx,
        reason: `Step ${stepNum} includes a phone number or callback request, which is blocked to prevent helpline scams.`,
      });
    }

    // 7. Every safe step must point at at least one on-screen button target_words entry.
    const targets = Array.isArray(step?.target_words)
      ? step.target_words.filter(
          (w): w is string => typeof w === "string" && w.trim().length > 0
        )
      : [];
    if (targets.length === 0) {
      problems.push({
        stepIndex: idx,
        reason: `Step ${stepNum} has no button words to tap. Add at least one target word from the screen.`,
      });
    }
  });

  return {
    ok: problems.length === 0,
    problems,
  };
}
