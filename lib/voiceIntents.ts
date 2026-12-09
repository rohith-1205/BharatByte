/**
 * Pure UI-level voice intent helpers for "show my screen" and detecting
 * unknown-task fallback replies without altering engine or safety rules.
 */
import { MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

const SHOW_SCREEN_PHRASES = [
  "show my screen",
  "see my screen",
  "look at my screen",
  "read my screen",
  "check my screen",
  "share my screen",
  "share screen",
  "my screen",
  "screen paaru",
  "screen kaatu",
  "en screen",
  "screen dekho",
  "meri screen",
  "திரையைப் பார்",
  "திரையை காட்டு",
  "मेरी स्क्रीन देखो",
  "स्क्रीन देखो",
  "स्क्रीन दिखाओ",
];

/**
 * Returns true when an utterance asks BharatByte to look at a screenshot.
 */
export function isShowMyScreenUtterance(rawText: string): boolean {
  const lower = rawText.trim().toLowerCase();
  if (!lower) return false;
  return SHOW_SCREEN_PHRASES.some((phrase) => lower.includes(phrase));
}

/**
 * Returns true when the engine returned its generic idle clarification reply
 * (meaning neither the rule router nor optional AI matched a known task).
 */
export function isUnknownTaskReply(replyText: string, lang: Lang): boolean {
  return replyText === MESSAGES.idleClarifyAll[lang];
}
