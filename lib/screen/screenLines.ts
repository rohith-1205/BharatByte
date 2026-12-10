/**
 * Groups raw on-device OCR words into clean, privacy-filtered screen lines with
 * coarse vertical position zones ("top" | "middle" | "bottom") for /api/screen/ask.
 * Handles status-bar removal, OCR noise filtering, address masking on-device,
 * quantity-stepper normalization, duplicate merging, and button-first priority caps.
 */
import { redact } from "@/lib/redact";
import { getWordBbox, type OcrBox, type OcrWord } from "@/lib/screen/types";

export type ScreenZone = "top" | "middle" | "bottom";

export interface ScreenLine {
  text: string;
  zone: ScreenZone;
}

export const MAX_SCREEN_LINE_LENGTH = 60;
export const MAX_SCREEN_LINES = 60;
export const MAX_SCREEN_TOTAL_CHARS = 2000;

const DIGIT_SENSITIVE_PATTERN = /^\d{4,8}$/;
const QUANTITY_SIGN_PATTERN = /^[+\-−–—]$/;
const QUANTITY_STEPPER_INLINE_FORWARD =
  /(^|\s)[-−–—]\s*(\d{1,2})\s*\+(?=\s|$)/g;
const QUANTITY_STEPPER_INLINE_REVERSE =
  /(^|\s)\+\s*(\d{1,2})\s*[-−–—](?=\s|$)/g;
const ADDRESS_CUES_PATTERN =
  /\b(road|rd|street|nagar|block|flat|floor|apartment|apt|layout|colony|cross|main|sector|phase|lane|near|opp)\b|(?:\bst\.|\b\d{6}\b)/i;
const ADDRESS_LABEL_PREFIX_PATTERN = /^(home|work|other)$/i;

interface RowWord {
  x0: number;
  text: string;
  confidence: number;
}

interface LineRow {
  avgCy: number;
  avgHeight: number;
  items: RowWord[];
}

function boxesOverlap(a: OcrBox, b: OcrBox): boolean {
  const noOverlap =
    a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
  return !noOverlap;
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Formats "- 1 +" quantity steppers (standalone or alongside item text) into "quantity: − 1 +". */
function normalizeQuantityStepper(text: string): string {
  if (/quantity:/i.test(text)) return text;
  const withForward = text.replace(
    QUANTITY_STEPPER_INLINE_FORWARD,
    (_m, lead: string, qty: string) => `${lead}quantity: − ${qty} +`
  );
  return withForward.replace(
    QUANTITY_STEPPER_INLINE_REVERSE,
    (_m, lead: string, qty: string) => `${lead}quantity: − ${qty} +`
  );
}

/**
 * Masks street addresses on-device before leaving ScreenHelp, preserving an
 * opening "Home", "Work", or "Other" tag when present.
 */
function maskAddressLine(text: string): string {
  if (!ADDRESS_CUES_PATTERN.test(text)) return text;

  const firstToken = text.split(/\s+/)[0] ?? "";
  const cleanFirst = firstToken.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "");
  if (ADDRESS_LABEL_PREFIX_PATTERN.test(cleanFirst)) {
    const label =
      cleanFirst.charAt(0).toUpperCase() + cleanFirst.slice(1).toLowerCase();
    return `${label} [address hidden]`;
  }
  return "[address hidden]";
}

/**
 * Builds cleaned, deduplicated, position-tagged screen lines from OCR words.
 * Priority order keeps all bottom-zone action bars first, then 1-4 word button
 * lines, then longer text in reading order, capped at 60 lines / 2000 chars.
 */
export function buildScreenLines(
  words: readonly OcrWord[],
  blackoutBoxes: readonly OcrBox[],
  imageHeight: number
): ScreenLine[] {
  // 1) Filter out blacked-out regions, 4-8 digit tokens, and low-confidence tiny noise.
  // Preserve "+" / "-" / "−" signs until row grouping so "- 1 +" steppers survive low OCR confidence.
  const filtered: {
    x0: number;
    cy: number;
    height: number;
    text: string;
    confidence: number;
  }[] = [];

  for (const word of words) {
    const raw = word.text.trim();
    if (!raw) continue;

    const compactDigits = raw.replace(/[\s-]+/g, "");
    if (DIGIT_SENSITIVE_PATTERN.test(compactDigits)) continue;

    if (
      raw.length <= 2 &&
      word.confidence < 55 &&
      !QUANTITY_SIGN_PATTERN.test(raw)
    ) {
      continue;
    }

    const box = getWordBbox(word);
    const hasCoords = box.x1 > box.x0 && box.y1 > box.y0;
    if (hasCoords && blackoutBoxes.some((b) => boxesOverlap(box, b))) {
      continue;
    }

    const height = Math.max(box.y1 - box.y0, 1);
    const cy = (box.y0 + box.y1) / 2;
    filtered.push({
      x0: box.x0,
      cy,
      height,
      text: raw,
      confidence: word.confidence,
    });
  }

  if (filtered.length === 0) return [];

  // Infer a usable vertical extent if callers pass 0 or a tiny fallback height.
  const maxWordY = filtered.reduce(
    (max, item) => Math.max(max, item.cy + item.height / 2),
    1
  );
  const safeHeight = imageHeight > 0 ? imageHeight : maxWordY;

  // 2) Group words into horizontal rows (vertical centres within ~60% of word height).
  const byY = [...filtered].sort((a, b) => a.cy - b.cy || a.x0 - b.x0);
  const rows: LineRow[] = [];

  for (const item of byY) {
    const lastRow = rows[rows.length - 1];
    const tolerance = lastRow
      ? Math.max(item.height, lastRow.avgHeight) * 0.6
      : 0;

    if (lastRow && Math.abs(item.cy - lastRow.avgCy) <= tolerance) {
      const count = lastRow.items.length;
      lastRow.avgCy = (lastRow.avgCy * count + item.cy) / (count + 1);
      lastRow.avgHeight = (lastRow.avgHeight * count + item.height) / (count + 1);
      lastRow.items.push({
        x0: item.x0,
        text: item.text,
        confidence: item.confidence,
      });
    } else {
      rows.push({
        avgCy: item.cy,
        avgHeight: item.height,
        items: [{ x0: item.x0, text: item.text, confidence: item.confidence }],
      });
    }
  }

  // 3) Format each row, drop top 5% status bar, mask addresses, normalize steppers, tag zone.
  const readingOrder: ScreenLine[] = [];

  for (const row of rows) {
    const ratio = row.avgCy / safeHeight;
    if (ratio <= 0.05) continue;

    row.items.sort((a, b) => a.x0 - b.x0);
    const rawJoined = row.items
      .map((item) => item.text)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    if (!rawJoined) continue;

    let text = normalizeQuantityStepper(rawJoined);
    // If this row contains no quantity stepper, drop stray low-confidence +/- OCR noise tokens.
    if (text === rawJoined) {
      text = row.items
        .filter(
          (item) =>
            !(QUANTITY_SIGN_PATTERN.test(item.text) && item.confidence < 55)
        )
        .map((item) => item.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    }

    if (!text) continue;
    text = maskAddressLine(text);
    text = redact(text).replace(/\s+/g, " ").trim();
    if (!text || text === "[REDACTED]") continue;

    text = text.slice(0, MAX_SCREEN_LINE_LENGTH).trim();
    if (!text) continue;

    const zone: ScreenZone =
      ratio <= 0.25 ? "top" : ratio >= 0.8 ? "bottom" : "middle";

    readingOrder.push({ text, zone });
  }

  // 4) Prioritise: bottom-zone lines -> short 1-4 word lines -> remaining lines.
  const bottomLines: ScreenLine[] = [];
  const shortButtonLines: ScreenLine[] = [];
  const restLines: ScreenLine[] = [];

  for (const line of readingOrder) {
    if (line.zone === "bottom") {
      bottomLines.push(line);
    } else if (countWords(line.text) <= 4) {
      shortButtonLines.push(line);
    } else {
      restLines.push(line);
    }
  }

  // 5) Deduplicate exact line texts and enforce 60-line / 2000-char caps.
  const prioritized = [...bottomLines, ...shortButtonLines, ...restLines];
  const finalLines: ScreenLine[] = [];
  const seenText = new Set<string>();
  let totalChars = 0;

  for (const line of prioritized) {
    if (seenText.has(line.text)) continue;
    if (finalLines.length >= MAX_SCREEN_LINES) break;
    if (totalChars + line.text.length > MAX_SCREEN_TOTAL_CHARS) break;

    seenText.add(line.text);
    finalLines.push(line);
    totalChars += line.text.length;
  }

  return finalLines;
}
