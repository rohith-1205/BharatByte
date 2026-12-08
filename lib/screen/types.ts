/**
 * Shared types for on-device OCR words and bounding boxes used across ScreenHelp.
 * Supports both Tesseract raw bbox ({ x0, y0, x1, y1 }) and ScreenBox ({ x, y, width, height }).
 */
import type { ScreenBox } from "@/lib/contracts/screen";

export interface OcrBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrWord {
  text: string;
  confidence: number;
  bbox?: OcrBox;
  box?: ScreenBox;
}

/** Extracts an { x0, y0, x1, y1 } bounding box from either bbox or box. */
export function getWordBbox(word: OcrWord): OcrBox {
  if (word.bbox) return word.bbox;
  if (word.box) {
    return {
      x0: word.box.x,
      y0: word.box.y,
      x1: word.box.x + word.box.width,
      y1: word.box.y + word.box.height,
    };
  }
  return { x0: 0, y0: 0, x1: 0, y1: 0 };
}
