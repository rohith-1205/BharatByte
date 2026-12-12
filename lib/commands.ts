/**
 * Multilingual voice command detection for BharatByte.
 * Supports English, romanised Tamil, native Tamil script, romanised Hindi,
 * and Devanagari script using normalize + fuzzy matching.
 */
import { scorePhraseMatch, type MatchScore } from "@/lib/matcher";
import { normalize } from "@/lib/normalize";

export type Command =
  | "done"
  | "repeat"
  | "simplify"
  | "back"
  | "stuck"
  | "help"
  | "exit"
  | "call";

export const COMMAND_PHRASES: Record<Command, string[]> = {
  done: [
    "done",
    "i'm done",
    "finished",
    "ok done",
    "all done",
    "completed",
    "it's open",
    "it is open",
    "opened",
    "is open",
    "chat is open",
    "ended the call",
    "call ended",
    "i ended",
    "cut the call",
    "typed it",
    "i typed",
    "selected",
    "i selected",
    "booked",
    "it's booked",
    "khul gaya",
    "thirandhuchu",
    "open aachu",
    "call mudinjiduchu",
    "aachu",
    "mudinjiduchu",
    "mudinjidhu",
    "panniyaachu",
    "ஆச்சு",
    "முடிஞ்சுது",
    "முடிந்தது",
    "பண்ணியாச்சு",
    "ho gaya",
    "kar liya",
    "ho gya",
    "हो गया",
    "कर लिया",
  ],
  repeat: [
    "repeat",
    "say again",
    "speak again",
    "tell again",
    "thirumba sollu",
    "thirumba sollunga",
    "marubadiyum sollu",
    "திரும்ப சொல்லு",
    "திரும்ப சொல்லுங்கள்",
    "மறுபடியும் சொல்லு",
    "phir se",
    "dobara bolo",
    "phir se bolo",
    "फिर से",
    "दोबारा बोलो",
    "फिर से बोलो",
  ],
  simplify: [
    "i don't understand",
    "don't understand",
    "explain simply",
    "simpler",
    "what should i tap",
    "what do i tap",
    "which button",
    "puriyala",
    "puriyavillai",
    "எதைத் தட்ட வேண்டும்",
    "எதை தட்டணும்",
    "எந்த பட்டன்",
    "புரியல",
    "புரியவில்லை",
    "samajh nahi aaya",
    "samajh nahi aa raha",
    "किस पर टैप करूँ",
    "क्या दबाऊँ",
    "समझ नहीं आया",
    "समझ नहीं आ रहा",
  ],
  back: [
    "go back",
    "previous",
    "previous step",
    "back",
    "pinnadi po",
    "pinnadi ponga",
    "பின்னாடி போ",
    "முந்தைய படி",
    "peeche jao",
    "peeche chalo",
    "पीछे जाओ",
    "पिछला",
  ],
  stuck: [
    "i'm stuck",
    "stuck",
    "not there",
    "can't find",
    "not showing",
    "maatikiten",
    "illa",
    "kanom",
    "theriyala",
    "மாட்டிக்கிட்டேன்",
    "இல்லை",
    "காணோம்",
    "தெரியல",
    "atak gaya",
    "nahi hai",
    "nahi mil raha",
    "अटक गया",
    "नहीं है",
    "नहीं मिल रहा",
  ],
  help: [
    "help me",
    "call family",
    "need help",
    "help pannunga",
    "udavi",
    "உதவி",
    "உதவி செய்யுங்கள்",
    "madad karo",
    "madad chahiye",
    "मदद करो",
    "मदद चाहिए",
  ],
  exit: [
    "go home",
    "go to home",
    "home page",
    "go back home",
    "main page",
    "stop",
    "cancel",
    "close",
    "exit",
    "quit",
    "leave it",
    "i'm done with this",
    "vendam",
    "venam",
    "podhum",
    "bas",
    "rehne do",
    "chhodo",
    "band karo",
    "வேண்டாம்",
    "போதும்",
    "வெளியே",
    "बस",
    "रहने दो",
    "छोड़ो",
    "बंद करो",
    "बाहर",
  ],
  call: [
    "call pannu",
    "call pannunga",
    "phone pannu",
    "phone pannunga",
    "call karo",
    "phone karo",
    "phone lagao",
    "ko call",
    "ko phone",
    "call my",
    "போன் பண்ணு",
    "போன் செய்",
    "அழைக்கவும்",
    "कॉल करो",
    "फ़ोन लगाओ",
    "फोन लगाओ",
    "फ़ोन करो",
    "फोन करो",
  ],
};

const VIDEO_OR_WHATSAPP_RE =
  /\b(?:video|whatsapp)\b|வீடியோ|வாட்ஸ்அப்|वीडियो|व्हाट्सएप/i;

/**
 * Detects which navigation or support command the user spoke/typed.
 * Returns null if no phrase matches within the fuzzy edit-distance threshold.
 */
export function detectCommand(text: string): Command | null {
  const normText = normalize(text);
  if (!normText) return null;

  let bestCommand: Command | null = null;
  let bestScore: MatchScore | null = null;

  for (const [command, phrases] of Object.entries(COMMAND_PHRASES) as Array<
    [Command, string[]]
  >) {
    // Never hijack a WhatsApp video call guide request into a phone-dial command.
    if (command === "call" && VIDEO_OR_WHATSAPP_RE.test(normText)) {
      continue;
    }
    // Require exact phrase boundaries for "exit" and "call" so unrelated words never fuzzy-match.
    const maxRatio = command === "exit" || command === "call" ? 0 : 0.25;
    for (const phrase of phrases) {
      const score = scorePhraseMatch(normText, phrase, maxRatio);
      if (!score) continue;

      if (
        !bestScore ||
        score.ratio < bestScore.ratio ||
        (score.ratio === bestScore.ratio && score.length > bestScore.length)
      ) {
        bestScore = score;
        bestCommand = command;
      }
    }
  }

  return bestCommand;
}
