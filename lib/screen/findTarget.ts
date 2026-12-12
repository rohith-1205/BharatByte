/**
 * Pure UI target matcher for on-device OCR results.
 * Matches target phrases case-insensitively across single words or neighbouring
 * words on the same horizontal line, returning "multiple" when ambiguous and
 * "not_found" when missing or below the confidence threshold.
 */
import type { ScreenBox, ScreenMatch } from "@/lib/contracts/screen";
import { getWordBbox, type OcrBox, type OcrWord } from "@/lib/screen/types";

export const MIN_MATCH_CONFIDENCE = 60;

/**
 * Subset of ScreenMatch produced by target matching before timing and blackout
 * counts are attached by /screen.
 */
export type FindTargetResult = Pick<ScreenMatch, "confidence"> & {
  status: Exclude<ScreenMatch["status"], "no_text">;
  box?: ScreenBox;
};

interface IndexedWord {
  index: number;
  word: OcrWord;
  tokens: string[];
}

interface LineGroup {
  avgCy: number;
  avgHeight: number;
  items: IndexedWord[];
}

interface CandidateMatch {
  box: OcrBox;
  confidence: number;
  wordIndices: number[];
  isWholeLine: boolean;
}

/** Normalizes text by lowercasing and trimming common outer punctuation. */
function cleanToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^[.,:;!?'"()[\]{}<>]+|[.,:;!?'"()[\]{}<>]+$/g, "");
}

/** Splits a string into cleaned non-empty lowercase tokens. */
function tokenize(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .map(cleanToken)
    .filter((token) => token.length > 0);
}

function getBoxHeight(box: OcrBox): number {
  return Math.max(box.y1 - box.y0, 1);
}

function getBoxCenterY(box: OcrBox): number {
  return (box.y0 + box.y1) / 2;
}

/** Groups words into horizontal reading lines sorted top-to-bottom, left-to-right. */
function groupWordsIntoLines(words: readonly OcrWord[]): IndexedWord[][] {
  const indexed: IndexedWord[] = [];

  for (let i = 0; i < words.length; i += 1) {
    const tokens = tokenize(words[i].text);
    if (tokens.length > 0) {
      indexed.push({ index: i, word: words[i], tokens });
    }
  }

  // Sort roughly top-to-bottom, then left-to-right before clustering into lines.
  indexed.sort((a, b) => {
    const aBox = getWordBbox(a.word);
    const bBox = getWordBbox(b.word);
    const cyDiff = getBoxCenterY(aBox) - getBoxCenterY(bBox);
    if (Math.abs(cyDiff) > 2) return cyDiff;
    return aBox.x0 - bBox.x0;
  });

  const lines: LineGroup[] = [];

  for (const item of indexed) {
    const itemBox = getWordBbox(item.word);
    const cy = getBoxCenterY(itemBox);
    const height = getBoxHeight(itemBox);

    const matchingLine = lines.find(
      (line) => Math.abs(cy - line.avgCy) <= Math.max(height, line.avgHeight) * 0.6
    );

    if (matchingLine) {
      const count = matchingLine.items.length;
      matchingLine.avgCy = (matchingLine.avgCy * count + cy) / (count + 1);
      matchingLine.avgHeight =
        (matchingLine.avgHeight * count + height) / (count + 1);
      matchingLine.items.push(item);
    } else {
      lines.push({ avgCy: cy, avgHeight: height, items: [item] });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => getWordBbox(a.word).x0 - getWordBbox(b.word).x0);
  }

  return lines.map((line) => line.items);
}

/** True when two left-to-right words on the same line sit close enough to form one phrase. */
function areNeighbouringWords(prev: OcrWord, next: OcrWord): boolean {
  const prevBox = getWordBbox(prev);
  const nextBox = getWordBbox(next);
  const maxHeight = Math.max(getBoxHeight(prevBox), getBoxHeight(nextBox), 10);
  const gap = nextBox.x0 - prevBox.x1;
  return gap >= -maxHeight * 0.5 && gap <= Math.max(maxHeight * 3, 40);
}

/** Merges multiple word boxes into one enclosing rectangle. */
function mergeBoxes(boxes: readonly OcrBox[]): OcrBox {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;

  for (const box of boxes) {
    if (box.x0 < x0) x0 = box.x0;
    if (box.y0 < y0) y0 = box.y0;
    if (box.x1 > x1) x1 = box.x1;
    if (box.y1 > y1) y1 = box.y1;
  }

  return { x0, y0, x1, y1 };
}

/**
 * Searches OCR words for any phrase in `targetPhrases`.
 * - Case-insensitive matching.
 * - Multi-word phrases can span neighbouring words on the same line.
 * - Rejects matches whose minimum word confidence is below 60.
 * - Returns "multiple" when 2+ distinct screen locations match.
 */
export function findTarget(
  words: readonly OcrWord[],
  targetPhrases: readonly string[]
): FindTargetResult {
  const normalizedPhrases = targetPhrases
    .map(tokenize)
    .filter((tokens) => tokens.length > 0);

  if (words.length === 0 || normalizedPhrases.length === 0) {
    return { status: "not_found", confidence: 0 };
  }

  const lines = groupWordsIntoLines(words);
  const matches: CandidateMatch[] = [];

  for (const phraseTokens of normalizedPhrases) {
    const phraseText = phraseTokens.join(" ");

    for (const line of lines) {
      for (let start = 0; start < line.length; start += 1) {
        const collectedWords: IndexedWord[] = [];
        const collectedTokens: string[] = [];

        for (let end = start; end < line.length; end += 1) {
          if (
            end > start &&
            !areNeighbouringWords(line[end - 1].word, line[end].word)
          ) {
            break;
          }

          collectedWords.push(line[end]);
          collectedTokens.push(...line[end].tokens);

          const joined = collectedTokens.join(" ");
          if (joined === phraseText) {
            const minConfidence = Math.min(
              ...collectedWords.map((item) => item.word.confidence)
            );
            if (minConfidence >= MIN_MATCH_CONFIDENCE) {
              matches.push({
                box: mergeBoxes(
                  collectedWords.map((item) => getWordBbox(item.word))
                ),
                confidence: minConfidence,
                wordIndices: collectedWords.map((item) => item.index),
                isWholeLine: collectedWords.length === line.length,
              });
            }
            break;
          }

          // Stop extending once we already exceed the target phrase token count.
          if (collectedTokens.length >= phraseTokens.length) {
            break;
          }
        }
      }
    }
  }

  // Deduplicate alias phrases pointing at the same word(s) on screen.
  const distinctMatches: CandidateMatch[] = [];
  const usedWordIndices = new Set<number>();

  // Prefer longer multi-word matches first when deduplicating overlapping phrases.
  const ordered = [...matches].sort(
    (a, b) => b.wordIndices.length - a.wordIndices.length
  );

  for (const match of ordered) {
    const overlapsExisting = match.wordIndices.some((idx) =>
      usedWordIndices.has(idx)
    );
    if (overlapsExisting) continue;

    for (const idx of match.wordIndices) {
      usedWordIndices.add(idx);
    }
    distinctMatches.push(match);
  }

  if (distinctMatches.length === 0) {
    return { status: "not_found", confidence: 0 };
  }

  const clampConfidence = (value: number) => Math.max(0, Math.min(100, value));

  let selected: CandidateMatch | null = null;
  if (distinctMatches.length === 1) {
    selected = distinctMatches[0];
  } else {
    // Disambiguate when 2+ matches exist (e.g. Uber heading "Confirm pickup spot"
    // vs standalone button "Confirm pickup"): pick ONLY if one spans an entire line.
    const wholeLineMatches = distinctMatches.filter((m) => m.isWholeLine);
    if (wholeLineMatches.length === 1) {
      selected = wholeLineMatches[0];
    }
  }

  if (!selected) {
    return {
      status: "multiple",
      confidence: clampConfidence(
        Math.max(...distinctMatches.map((m) => m.confidence))
      ),
    };
  }

  return {
    status: "found",
    box: {
      x: selected.box.x0,
      y: selected.box.y0,
      width: Math.max(0, selected.box.x1 - selected.box.x0),
      height: Math.max(0, selected.box.y1 - selected.box.y0),
    },
    confidence: clampConfidence(selected.confidence),
  };
}
