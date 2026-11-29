/**
 * Scripted Demo mode scenarios for BharatByte across Swiggy, WhatsApp, Uber, and Scam alerts.
 * Each utterance pairs spoken text with an English subtitle so judges can follow every turn.
 */
import type { Lang } from "@/lib/types";

export interface DemoUtterance {
  text: string;
  en: string;
}

export interface DemoScenario {
  id: "tamil" | "hindi" | "mixed_english" | "scam" | "whatsapp_ta" | "uber_hi";
  label: string;
  lang: Lang;
  utterances: DemoUtterance[];
}

// short pause so the story keeps moving
export const DEMO_PAUSE_MS = 1500;
// cap per-turn demo audio playback so slow audio never stalls a story
export const DEMO_TURN_AUDIO_CAP_MS = 4000;

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "tamil",
    label: "1. Tamil (Swiggy)",
    lang: "ta",
    utterances: [
      {
        text: "Swiggy-la address maathanum, epdi?",
        en: "I want to change my address on Swiggy, how do I do it?",
      },
      { text: "ஆச்சு", en: "Done" },
      {
        text: "Add address இல்ல, Home Work தான் இருக்கு",
        en: "There is no Add address, only Home and Work are there",
      },
      { text: "ஆச்சு", en: "Done" },
      { text: "புரியல", en: "I don't understand" },
      { text: "ஆச்சு", en: "Done" },
      { text: "ஆச்சு", en: "Done" },
    ],
  },
  {
    id: "hindi",
    label: "2. Hindi (Swiggy)",
    lang: "hi",
    utterances: [
      {
        text: "Swiggy mein address badalna hai",
        en: "I need to change my address in Swiggy",
      },
      { text: "हो गया", en: "Done" },
      { text: "समझ नहीं आया", en: "I didn't understand" },
      { text: "हो गया", en: "Done" },
      { text: "हो गया", en: "Done" },
      { text: "हो गया", en: "Done" },
    ],
  },
  {
    id: "mixed_english",
    label: "3. Mixed English",
    lang: "en",
    utterances: [
      {
        text: "I want to change my Swiggy address, kaise karu?",
        en: "I want to change my Swiggy address, how do I do it?",
      },
      { text: "done", en: "Done" },
      { text: "I'm stuck", en: "I'm stuck" },
      {
        text: "I see Home, Work and Add address",
        en: "I see Home, Work and Add address",
      },
      { text: "done", en: "Done" },
      { text: "done", en: "Done" },
      { text: "done", en: "Done" },
    ],
  },
  {
    id: "scam",
    label: "4. Scam",
    lang: "ta",
    utterances: [
      {
        text: "Oruthar bank-la irundhu phone panni OTP kekkaranga",
        en: "Someone called from the bank and is asking for my OTP",
      },
      { text: "help me", en: "Help me" },
    ],
  },
  {
    id: "whatsapp_ta",
    label: "5. WhatsApp (Tamil)",
    lang: "ta",
    utterances: [
      {
        text: "Amma-ku video call pannanum",
        en: "I want to make a video call to Amma",
      },
      { text: "ஆச்சு", en: "Done" },
      { text: "ஆச்சு", en: "Done" },
      { text: "ஆச்சு", en: "Done" },
      { text: "ஆச்சு", en: "Done" },
    ],
  },
  {
    id: "uber_hi",
    label: "6. Uber (Hindi)",
    lang: "hi",
    utterances: [
      { text: "मुझे ऑटो बुक करना है", en: "I want to book an auto" },
      { text: "हो गया", en: "Done" },
      { text: "हो गया", en: "Done" },
      { text: "हो गया", en: "Done" },
      { text: "हो गया", en: "Done" },
    ],
  },
];
