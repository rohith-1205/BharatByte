/**
 * Deterministic, pure code-only safety linter for family-authored guides.
 * Rejects steps that disclose credentials or contain situational scam cues, remote screen-sharing apps,
 * web/SMS/WhatsApp links, 10+ digit phone numbers/callbacks, invalid lengths,
 * or invalid guide step counts/languages.
 */
import type { TeachSafety, TeachSafetyProblem } from "@/lib/contracts/teach";
import { checkSafety } from "@/lib/safety";
import { MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

interface LintStepShape {
  instruction_text?: Partial<Record<Lang, string>>;
  simple_text?: Partial<Record<Lang, string>>;
  target?: unknown;
  target_words?: unknown;
}

interface LintGuideShape {
  title?: Partial<Record<Lang, string>>;
  languages?: unknown;
  steps?: unknown;
}

// Payment and credential words are allowed in family-authored instructions.
// Keep blocking direct instructions to disclose a secret or scam-style pressure.
const CREDENTIAL_DISCLOSURE_PATTERNS: RegExp[] = [
  /\b(?:share|send|tell|give|reveal|read\s+out)\b.{0,50}\b(?:otp|m?pin|cvv|cvc|password|passcode|card\s+number)\b/i,
  /\b(?:otp|m?pin|cvv|cvc|password|passcode)\b.{0,50}\b(?:share|send|tell|give|reveal|caller|stranger)\b/i,
  /\b(?:caller|stranger|agent|customer\s+care)\b.{0,50}\b(?:otp|m?pin|cvv|password|passcode)\b/i,
  /\b(?:otp|pin)\s+(?:sollu|sollunga|kodunga|bhejo|batao)\b/i,
  /(?:ஓடிபி|பின்).{0,40}(?:பகிர|சொல்ல|கொட|அனுப்ப)/u,
  /(?:ओटीपी|पिन).{0,40}(?:बताओ|दीजिए|भेजो|भेजें|साझा|एजेंट|कॉलर)/u,
];

const CREDENTIAL_ENTRY_PATTERNS: RegExp[] = [
  /\b(?:enter|type|input|fill\s+in|key\s+in)\b.{0,40}\b(?:otp|m?pin|cvv|password|passcode)\b/i,
  /\b(?:otp|m?pin|cvv|password|passcode)\b.{0,40}\b(?:enter|type|input|fill)\b/i,
  /\b(?:otp|pin)\b.{0,24}\b(?:podu|dalo|daalo|enter|type)\b/i,
  /(?:ஓடிபி|பின்).{0,40}(?:உள்ளிட|டைப்)/u,
  /(?:ओटीपी|पिन).{0,40}(?:दर्ज|भरें|डालें|टाइप)/u,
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

    // 2. Block credential disclosure, while allowing ordinary entry instructions.
    const credentialDisclosure = matchesAny(
      combined,
      CREDENTIAL_DISCLOSURE_PATTERNS
    );
    const safeCredentialEntry = matchesAny(
      combined,
      CREDENTIAL_ENTRY_PATTERNS
    );
    if (
      credentialDisclosure ||
      (safetyHits?.reason === "otp_pin" && !safeCredentialEntry)
    ) {
      problems.push({
        stepIndex: idx,
        reason: MESSAGES.teachCredentialDisclosureBlocked[
          chosenLang ?? "en"
        ].replace("{step}", String(stepNum)),
      });
    }

    // 3. Block scam-style payment pressure; normal payment guidance is allowed.
    if (safetyHits?.reason === "money_pressure") {
      problems.push({
        stepIndex: idx,
        reason: MESSAGES.teachMoneyPressureBlocked[chosenLang ?? "en"].replace(
          "{step}",
          String(stepNum)
        ),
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

    // 7. A step with a concrete target must identify its on-screen button.
    // Family steps with target=null can still guide by spoken text alone.
    const targets = Array.isArray(step?.target_words)
      ? step.target_words.filter(
          (w): w is string => typeof w === "string" && w.trim().length > 0
        )
      : [];
    if (step?.target !== null && targets.length === 0) {
      problems.push({
        stepIndex: idx,
        reason: `Step ${stepNum} has a screen target but no button words to match.`,
      });
    }
  });

  return {
    ok: problems.length === 0,
    problems,
  };
}
