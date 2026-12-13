/** POST /api/home/ask: consent-gated, text-only answers for unknown Home questions. */
import { z } from "zod";
import { getAllGuides } from "@/lib/guides";
import { callLlmJson, isLlmConfigured, LlmProviderError } from "@/lib/llm/provider";
import { redact } from "@/lib/redact";
import { checkSafety, type SafetyReason } from "@/lib/safety";
import { detectQuestionLang } from "@/lib/questionLang";
import { formatSafetyReply, MESSAGES } from "@/lib/messages";
import { acquireInFlightSlot, checkSharedNetworkRateLimit } from "@/lib/security/rateLimit";
import { requireJson, requireSameOrigin } from "@/lib/security/guard";
import { apiError, json } from "@/lib/security/http";
import type { Lang } from "@/lib/types";

export const runtime = "nodejs";

const TIMEOUT_MS = 8000;
const MAX_CHARS = 320;
const MAX_TOKENS = 800;
const PairSchema = z.object({ question: z.string().trim().min(1).max(200), answer: z.string().trim().min(1).max(320) }).strict();
const RequestSchema = z.object({
  question: z.string().trim().min(1).max(200),
  history: z.array(PairSchema).max(3),
  lang: z.enum(["en", "ta", "hi"]),
}).strict();
const OutputSchema = z.object({
  reply_text: z.string().trim().min(1).max(1000),
  reply_lang: z.enum(["en", "ta", "hi"]),
  cannot_help: z.boolean(),
  suggested_guide_id: z.string().trim().min(1).max(80).nullable().optional(),
}).strict();

const SYSTEM = "You give brief, safe general answers to an elderly Indian phone user. Answer the latest question in the question's language: English, Tamil, or Hindi. The history field holds the user's earlier questions and your earlier answers in this same conversation, oldest first; the latest question may be a follow-up to them (for example it may say \"it\", \"that app\" or \"what next?\"), so read the history and answer in that context, continuing from your earlier answer instead of repeating it. Tanglish must receive Tamil script; Hinglish must receive Devanagari. Keep reply_text plain, useful, and no longer than 2 short sentences. Home AI gives general information about the user's question; it does not inspect or describe a screen. For any ordinary task that can involve a purchase or payment—including bookings, orders, bills, subscriptions, and renewals—give useful steps from the start and explain that checkout/payment happens only in the official app or website. Do not refuse the overall task just because it eventually costs money. Never ask for or provide specific OTPs, PINs, passwords, card details, or bank details; if the user asks about sharing these or handling a suspicious payment request, advise them to stop and verify with someone they trust. Do not claim to have done anything, tap, call, pay, send, or listen. For weather, news, current prices, or schedules say you cannot check live information. For medical, legal, or money decisions provide general information only and recommend a trusted person or qualified professional. For unsupported phone tasks, give a sensible general sequence without inventing exact app labels or screen contents. If a fixed existing guide exactly fits, set suggested_guide_id to its id; otherwise null. cannot_help is true when you cannot safely answer. Return only JSON: {reply_text, reply_lang, cannot_help, suggested_guide_id}.";
const NO_LIVE_INFO: Record<Lang, string> = MESSAGES.homeAiLiveInfoLimit;
const PAYMENT_RE = /(?:\b(?:pay(?:ment)?|paying|transfer(?:ring)? money|send money|bank transfer|upi|bill payment|bank)\b|பணம்|செலுத்த|கட்டணம்|பரிமாற்றம்|भुगतान|पैसे|ट्रांसफर|बैंक)/iu;
const PAID_TASK_RE = /(?:\b(?:book(?:ing)?|buy|purchase|order|subscribe|subscription|renew|recharge|reserv(?:e|ation)|ticket|train|flight|airline|hotel|room|food|grocer(?:y|ies)|delivery|movie|cinema|electricity bill|phone bill|utility bill|appointment|service|plan|course|fees?)\b|முன்பதிவு|பதிவு|வாங்க|ஆர்டர்|டிக்கெட்|ரயில்|விமான|ஹோட்டல்|உணவு|மளிகை|பில்|மின்கட்டணம்|சந்தா|புதுப்பி|ரீசார்ஜ்|बुक|बुकिंग|खरीद|ऑर्डर|टिकट|ट्रेन|रेल|फ्लाइट|होटल|खाना|किराना|बिल|बिजली|सब्सक्रिप्शन|रिचार्ज|नवीनीकरण|आरक्षण)/iu;
const CREDENTIAL_RE = /(?:\b(?:otp|one.time.password|pin|m.?pin|password|passcode|cvv|bank details|account number|ifsc|anydesk|teamviewer|quick.?support|rustdesk|screen share)\b|ஓடிபி|பின்|கடவுச்சொல்|வங்கி விவரம்|எனிடெஸ்க்|திரை பகிர்வு|ओटीपी|पिन|पासवर्ड|बैंक विवरण|एनीडेस्क|टीमव्यूअर)/iu;
const LIVE_RE = /(?:\b(?:weather|forecast|news|headlines|price|prices|schedule|timetable|train time|flight status)\b|வானிலை|செய்தி|விலை|நேர அட்டவணை|मौसम|खबर|कीमत|समय सारणी)/iu;
const DECISION_RE = /(?:\b(?:medical|medicine|symptom|diagnos|doctor|legal|lawyer|court case|should i invest|loan|debt|tax advice)\b|மருத்துவ|மருந்து|சட்ட|வழக்கு|முதலீடு|கடன்|चिकित्सा|दवा|कानूनी|वकील|मुकदमा|निवेश|कर्ज)/iu;
const LIVE_FIXED: Record<Lang, string> = NO_LIVE_INFO;

function shorten(text: string): string {
  const clean = redact(text).replace(/\s+/g, " ").trim();
  if (clean.length <= MAX_CHARS) return clean;
  const head = clean.slice(0, MAX_CHARS);
  const end = Math.max(head.lastIndexOf("."), head.lastIndexOf("?"), head.lastIndexOf("!"), head.lastIndexOf("।"), head.lastIndexOf("॥"));
  if (end > 0) return head.slice(0, end + 1).trim();
  const space = clean.lastIndexOf(" ", MAX_CHARS - 2);
  return `${clean.slice(0, space > 0 ? space : MAX_CHARS - 1).trimEnd()}…`;
}

function scriptMatches(text: string, lang: Lang): boolean {
  return lang === "ta" ? /[\u0B80-\u0BFF]/.test(text) : lang === "hi" ? /[\u0900-\u097F]/.test(text) : true;
}

function actualLang(text: string, fallback: Lang): Lang {
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  return fallback;
}

function safeSafetyReason(text: string): SafetyReason | null {
  const direct = checkSafety(text);
  if (direct.risky) return direct.reason;
  if (CREDENTIAL_RE.test(text)) return /anydesk|teamviewer|quick.?support|rustdesk|screen share|एनीडेस्क|டீம்வியூ|திரை பகிர்வு/iu.test(text) ? "remote_app" : "otp_pin";
  return null;
}

function jsonPayload(question: string, history: Array<{ question: string; answer: string }>, lang: Lang): string {
  return JSON.stringify({ question, history, lang, guides: getAllGuides().map((guide) => ({ id: guide.guide_id, title: guide.title[lang] ?? guide.title.en, start_phrases: guide.start_phrases })) });
}

export async function POST(request: Request) {
  const originErr = requireSameOrigin(request);
  if (originErr) return originErr;
  const contentErr = requireJson(request);
  if (contentErr) return contentErr;

  const limit = checkSharedNetworkRateLimit(request, "home-ask", 8, 60_000, 240);
  if (!limit.allowed) return apiError("rate_limited", "Please wait a minute and try again.", 429);

  let raw: unknown;
  try { raw = await request.json(); } catch { return apiError("bad_request", "Invalid JSON body.", 400); }
  const parsed = RequestSchema.safeParse(raw);
  if (!parsed.success) return apiError("bad_request", "Invalid Home question request.", 400);

  const question = redact(parsed.data.question).replace(/\s+/g, " ").trim().slice(0, 200);
  const history = parsed.data.history.map((pair) => ({
    question: redact(pair.question).replace(/\s+/g, " ").trim().slice(0, 200),
    answer: redact(pair.answer).replace(/\s+/g, " ").trim().slice(0, 320),
  }));
  const contextualText = [...history.flatMap((pair) => [pair.question, pair.answer]), question].join(" ");
  const safety = safeSafetyReason(contextualText);
  if (safety) return json({ kind: "safety", reason: safety }, 200);

  const lang = detectQuestionLang(question, parsed.data.lang);
  if (LIVE_RE.test(question)) return json({ kind: "answer", reply_text: LIVE_FIXED[lang], reply_lang: lang, cannot_help: true, suggested_guide_id: null }, 200);
  // A follow-up like "how do I pay for it?" is fine when the earlier question was about an order or booking.
  const isPaidTask = [question, ...history.map((pair) => pair.question)].some((text) => PAID_TASK_RE.test(text));
  if (PAYMENT_RE.test(question) && !isPaidTask) return json({ kind: "answer", reply_text: MESSAGES.homeAiPaymentLimit[lang], reply_lang: lang, cannot_help: true, suggested_guide_id: null }, 200);
  if (DECISION_RE.test(question)) return json({ kind: "answer", reply_text: MESSAGES.homeAiDecisionLimit[lang], reply_lang: lang, cannot_help: true, suggested_guide_id: null }, 200);
  if (!isLlmConfigured()) return json({ error: "ai_unavailable" }, 501);

  const releaseSlot = acquireInFlightSlot("llm-expensive");
  if (!releaseSlot) return apiError("rate_limited", "Busy, please try again.", 429);
  const deadline = Date.now() + TIMEOUT_MS;
  const payload = jsonPayload(question, history, lang);
  try {
    const output = await callLlmJson({ system: SYSTEM, user: payload, maxTokens: MAX_TOKENS, timeoutMs: TIMEOUT_MS });
    const result = OutputSchema.safeParse(output);
    if (!result.success) {
      console.error("[home/ask] fail: schema_invalid");
      return json({ error: "ai_unavailable", message: "AI help is not available right now." }, 502);
    }
    let chosen = result.data;
    let reply = redact(chosen.reply_text);
    const answerSafety = safeSafetyReason(reply);
    if (answerSafety) {
      return json({ kind: "answer", reply_text: formatSafetyReply(lang, answerSafety), reply_lang: lang, cannot_help: true, suggested_guide_id: null }, 200);
    }
    if (!scriptMatches(reply, lang) && lang !== "en" && Date.now() < deadline - 200) {
      const language = lang === "ta" ? "Tamil script" : "Devanagari Hindi";
      try {
        const retry = await callLlmJson({ system: `${SYSTEM} The reply MUST use ${language}.`, user: payload, maxTokens: MAX_TOKENS, timeoutMs: deadline - Date.now() });
        const retryParsed = OutputSchema.safeParse(retry);
        if (retryParsed.success) {
          const retrySafety = safeSafetyReason(retryParsed.data.reply_text);
          if (retrySafety) return json({ kind: "answer", reply_text: formatSafetyReply(lang, retrySafety), reply_lang: lang, cannot_help: true, suggested_guide_id: null }, 200);
          chosen = retryParsed.data;
          reply = redact(chosen.reply_text);
        }
      } catch { /* Keep the first validated answer, matching Screen help fallback behavior. */ }
    }
    const replyText = shorten(reply);
    const suggested = chosen.suggested_guide_id && getAllGuides().some((guide) => guide.guide_id === chosen.suggested_guide_id) ? chosen.suggested_guide_id : null;
    return json({ kind: "answer", reply_text: replyText, reply_lang: actualLang(replyText, chosen.reply_lang), cannot_help: chosen.cannot_help, suggested_guide_id: suggested }, 200);
  } catch (error) {
    if (error instanceof LlmProviderError) console.error(`[home/ask] fail: ${error.code}`);
    else console.error("[home/ask] fail: error");
    return json({ error: "ai_unavailable", message: "AI help is not available right now." }, 502);
  } finally { releaseSlot(); }
}
