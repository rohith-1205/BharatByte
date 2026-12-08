/**
 * Pure helper that finds OCR word bounding boxes containing 4 to 8 digits
 * (ignoring spaces and hyphens) so sensitive numbers such as OTPs, PINs, or
 * phone digits can be blacked out on-device before showing a screenshot.
 */
import { getWordBbox, type OcrBox, type OcrWord } from "@/lib/screen/types";

const DIGIT_SENSITIVE_PATTERN = /^\d{4,8}$/;

/**
 * Returns bounding boxes for every OCR word whose text is purely 4 to 8 digits
 * after removing spaces and hyphens. Words with letters or fewer/more digits
 * are ignored.
 */
export function findBlackoutBoxes(words: readonly OcrWord[]): OcrBox[] {
  const boxes: OcrBox[] = [];

  for (const word of words) {
    // Remove whitespace and hyphens so formats like "1234 5678" or "12-34-56" are caught.
    const compact = word.text.replace(/[\s-]+/g, "");
    if (DIGIT_SENSITIVE_PATTERN.test(compact)) {
      boxes.push({ ...getWordBbox(word) });
    }
  }

  return boxes;
}
