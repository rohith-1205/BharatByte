/**
 * Self-hosted, offline-capable on-device OCR wrapper using tesseract.js.
 * Reuses a single browser Web Worker configured with local assets under
 * /tesseract/ and scales screenshots whose longer side exceeds 2400px.
 */
import type { Worker } from "tesseract.js";
import type { ScreenBox } from "@/lib/contracts/screen";

export const MAX_SCREENSHOT_SIDE = 2400;

export interface OcrDetectedWord {
  text: string;
  confidence: number;
  box: ScreenBox;
}

export interface ReadScreenshotResult {
  words: OcrDetectedWord[];
  ms: number;
}

export type OcrProgressHandler = (progressPct: number, statusNote: string) => void;

let sharedWorkerPromise: Promise<Worker> | null = null;
let recognizeQueue: Promise<unknown> = Promise.resolve();
let activeProgressHandler: OcrProgressHandler | null = null;

/** Decodes an image Blob in memory and scales its longer side down to <= 2400px. */
export async function prepareScreenshotCanvas(
  blob: Blob,
  maxLongerSide: number = MAX_SCREENSHOT_SIDE
): Promise<HTMLCanvasElement> {
  if (
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function" ||
    typeof Image === "undefined"
  ) {
    throw new Error("Image decoding is unavailable in this environment.");
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode the screenshot image."));
    };
    image.src = objectUrl;
  });

  const naturalWidth = Math.max(1, img.naturalWidth);
  const naturalHeight = Math.max(1, img.naturalHeight);
  const longerSide = Math.max(naturalWidth, naturalHeight);
  const scale = longerSide > maxLongerSide ? maxLongerSide / longerSide : 1;

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not draw screenshot onto canvas.");
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function getOcrWorker(): Promise<Worker> {
  if (!sharedWorkerPromise) {
    sharedWorkerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      return createWorker("eng", 1, {
        workerPath: "/tesseract/worker.min.js",
        corePath: "/tesseract",
        langPath: "/tesseract",
        workerBlobURL: false,
        logger: (message) => {
          if (!activeProgressHandler) return;
          if (message.status === "recognizing text") {
            const pct = Math.max(
              15,
              Math.round((message.progress ?? 0) * 100)
            );
            activeProgressHandler(pct, `Reading text (${pct}%)...`);
          } else if (message.status) {
            activeProgressHandler(10, "Loading on-device reader...");
          }
        },
      });
    })().catch((err) => {
      sharedWorkerPromise = null;
      throw err;
    });
  }

  return sharedWorkerPromise;
}

/**
 * Runs English OCR locally on the phone using a shared tesseract.js worker
 * backed by self-hosted files in /tesseract/. Never sends bytes over the network.
 */
export function readScreenshot(
  blob: Blob,
  onProgress?: OcrProgressHandler
): Promise<ReadScreenshotResult> {
  const run = recognizeQueue.then(async () => {
    const startedAt = performance.now();
    activeProgressHandler = onProgress ?? null;

    try {
      onProgress?.(5, "Preparing image on your phone...");
      const canvas = await prepareScreenshotCanvas(blob, MAX_SCREENSHOT_SIDE);
      const worker = await getOcrWorker();

      // Request blocks so Tesseract.js v7 includes word boxes and confidence scores.
      const result = await worker.recognize(canvas, {}, { blocks: true });

      const words: OcrDetectedWord[] = (result.data.blocks ?? []).flatMap(
        (block) =>
          block.paragraphs.flatMap((paragraph) =>
            paragraph.lines.flatMap((line) =>
              line.words.map((word) => ({
                text: word.text,
                confidence: word.confidence,
                box: {
                  x: word.bbox.x0,
                  y: word.bbox.y0,
                  width: Math.max(0, word.bbox.x1 - word.bbox.x0),
                  height: Math.max(0, word.bbox.y1 - word.bbox.y0),
                },
              }))
            )
          )
      );

      onProgress?.(100, "");
      const ms = Math.max(1, Math.round(performance.now() - startedAt));
      return { words, ms };
    } finally {
      activeProgressHandler = null;
    }
  });

  // Keep queue moving even if one call throws.
  recognizeQueue = run.catch(() => {});
  return run;
}

/** Terminates the shared OCR worker cleanly (mainly for tests or full teardown). */
export async function terminateOcrWorker(): Promise<void> {
  const pending = sharedWorkerPromise;
  sharedWorkerPromise = null;
  if (!pending) return;
  try {
    const worker = await pending;
    await worker.terminate();
  } catch {
    // Ignore cleanup errors.
  }
}
