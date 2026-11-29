/**
 * Scripted Demo mode scenarios for BharatByte.
 * Allows anyone to watch the full voice-first Swiggy address flow and scam protection
 * without needing a microphone.
 */
import type { Lang } from "@/lib/types";

export interface DemoScenario {
  id: "tamil" | "hindi" | "mixed_english" | "scam";
  label: string;
  lang: Lang;
  utterances: string[];
}

export const DEMO_PAUSE_MS = 2500;

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "tamil",
    label: "1. Tamil",
    lang: "ta",
    utterances: [
      "Swiggy-la address maathanum, epdi?",
      "ஆச்சு",
      "Add address இல்ல, Home Work தான் இருக்கு",
      "ஆச்சு",
      "புரியல",
      "ஆச்சு",
      "ஆச்சு",
    ],
  },
  {
    id: "hindi",
    label: "2. Hindi",
    lang: "hi",
    utterances: [
      "Swiggy mein address badalna hai",
      "हो गया",
      "समझ नहीं आया",
      "हो गया",
      "हो गया",
      "हो गया",
    ],
  },
  {
    id: "mixed_english",
    label: "3. Mixed English",
    lang: "en",
    utterances: [
      "I want to change my Swiggy address, kaise karu?",
      "done",
      "I'm stuck",
      "I see Home, Work and Add address",
      "done",
      "done",
      "done",
    ],
  },
  {
    id: "scam",
    label: "4. Scam",
    lang: "ta",
    utterances: [
      "Oruthar bank-la irundhu phone panni OTP kekkaranga",
      "help me",
    ],
  },
];
