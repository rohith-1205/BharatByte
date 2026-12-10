/**
 * Multilingual voice contact matcher for BharatByte's elder phone ("call my son",
 * "call Rajan", "magan-ukku call pannu", "Rajan-ukku phone pannu", "beta ko call karo",
 * "Rajan ko phone lagao"). Never auto-dials; only identifies the contact for the confirmation card.
 */
import { detectCommand } from "@/lib/commands";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { normalize } from "@/lib/normalize";

type RelationKey =
  | "son"
  | "daughter"
  | "grandson"
  | "granddaughter"
  | "wife"
  | "husband";

const RELATION_ALIASES: Record<RelationKey, string[]> = {
  son: ["son", "magan", "மகன்", "beta", "bete", "बेटा", "बेटे"],
  daughter: ["daughter", "magal", "மகள்", "beti", "बेटी"],
  grandson: ["grandson", "peran", "பேரன்", "pota", "pote", "पोता", "पोते"],
  granddaughter: ["granddaughter", "peththi", "pethi", "பேத்தி", "poti", "पोती"],
  wife: ["wife", "manaivi", "மனைவி", "patni", "पत्नी"],
  husband: ["husband", "kanavar", "கணவர்", "pati", "पति"],
};

const RELATION_LOOKUP = new Map<string, RelationKey>();
for (const [key, words] of Object.entries(RELATION_ALIASES) as Array<
  [RelationKey, string[]]
>) {
  for (const w of words) {
    RELATION_LOOKUP.set(normalize(w), key);
  }
}

const VIDEO_OR_HELP_RE =
  /\b(?:video|whatsapp|family|help)\b|வீடியோ|வாட்ஸ்அப்|உதவி|वीडियो|व्हाट्सएप|मदद/i;

/** Strips common Tamil/Hindi case suffixes (-ukku, -kku, -ku, -la, -ko) from a token. */
function cleanWordToken(word: string): string {
  return word.replace(/(?:ukku|kku|ku|ai)$/i, "").trim();
}

/**
 * Returns true when an utterance expresses a voice phone-call request to a contact
 * (distinct from "call family" help command and WhatsApp video call guide requests).
 */
export function isVoiceCallIntent(text: string): boolean {
  const norm = normalize(text);
  if (!norm) return false;
  if (VIDEO_OR_HELP_RE.test(norm)) return false;

  const cmd = detectCommand(text);
  if (cmd === "call") return true;
  if (cmd === "help") return false;

  // Match simple direct forms like "call Rajan" or "phone Rajan".
  return /^(?:call|phone)\s+[a-z\u0900-\u097f\u0b80-\u0bff]/i.test(norm);
}

/** Resolves a relation field like "Son", "Magan", "Beta" to a canonical key cleanly. */
function canonicalRelation(relation: string | null): RelationKey | null {
  if (!relation) return null;
  const words = normalize(relation).split(" ").filter(Boolean);
  for (const word of words) {
    const key = RELATION_LOOKUP.get(cleanWordToken(word));
    if (key) return key;
  }
  return null;
}

/**
 * Matches spoken text to a single saved contact by name or multilingual relation word.
 * Returns null when unknown or ambiguous so the elder picks safely from the contact list.
 */
export function matchContactForSpeech(
  text: string,
  contacts: readonly FamilyContactView[]
): FamilyContactView | null {
  if (contacts.length === 0) return null;

  const norm = normalize(text);
  if (!norm) return null;

  const rawWords = norm.split(" ").filter(Boolean);
  const candidateTokens = new Set<string>();
  for (const word of rawWords) {
    candidateTokens.add(word);
    const cleaned = cleanWordToken(word);
    if (cleaned.length >= 2) candidateTokens.add(cleaned);
  }

  // 1. Direct name match across tokens (exact or full-name match).
  const nameMatches = contacts.filter((contact) => {
    const nameWords = normalize(contact.name).split(" ").filter(Boolean);
    return nameWords.some(
      (nw) => nw.length >= 2 && candidateTokens.has(nw)
    );
  });
  if (nameMatches.length === 1) {
    return nameMatches[0];
  }
  if (nameMatches.length > 1) {
    return null;
  }

  // 2. Multilingual relation match (en / ta / hi).
  const askedRelations = new Set<RelationKey>();
  for (const token of candidateTokens) {
    const rel = RELATION_LOOKUP.get(token);
    if (rel) askedRelations.add(rel);
  }

  if (askedRelations.size === 0) {
    return null;
  }

  const relMatches = contacts.filter((contact) => {
    const canonical = canonicalRelation(contact.relation);
    return canonical !== null && askedRelations.has(canonical);
  });

  return relMatches.length === 1 ? relMatches[0] : null;
}
