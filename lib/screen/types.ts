/**
 * Shared types for on-device OCR words and bounding boxes used on /screen.
 * Coordinates use image pixel space: top-left (x0, y0) to bottom-right (x1, y1).
 */
export interface OcrBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrWord {
  text: string;
  confidence: number;
  bbox: OcrBox;
}
