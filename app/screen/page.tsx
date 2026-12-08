/**
 * On-device mobile screen reader page (/screen) for BharatByte.
 * Accepts a screenshot from Android's Share menu (?shared=1 via Cache Storage)
 * or the file picker, runs English tesseract.js OCR strictly in the browser,
 * blacks out 4-8 digit numbers before display, and highlights a searched button.
 */
"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Camera, Search, ShieldCheck, X } from "lucide-react";
import { findBlackoutBoxes } from "@/lib/screen/blackout";
import { findTarget } from "@/lib/screen/findTarget";
import {
  SHARED_SCREENSHOT_CACHE,
  SHARED_SCREENSHOT_KEY,
} from "@/lib/screen/sharedCache";
import type { ScreenBox } from "@/lib/contracts/screen";
import type { OcrWord } from "@/lib/screen/types";

type ReaderStatus = "idle" | "reading" | "ready" | "error";

const MAX_CANVAS_WIDTH = 1400;

/** Decodes an image Blob/File in browser memory and returns its HTMLImageElement. */
function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode the selected image."));
    };
    img.src = objectUrl;
  });
}

/** Draws a thick saffron ring and pointing arrow around the matched button box. */
function drawTargetHighlight(
  ctx: CanvasRenderingContext2D,
  box: ScreenBox,
  canvasWidth: number,
  canvasHeight: number
) {
  const pad = Math.max(8, Math.round(canvasWidth * 0.014));
  const strokeWidth = Math.max(6, Math.round(canvasWidth * 0.01));

  const rx = Math.max(4, box.x - pad);
  const ry = Math.max(4, box.y - pad);
  const rw = Math.min(canvasWidth - rx - 4, box.width + pad * 2);
  const rh = Math.min(canvasHeight - ry - 4, box.height + pad * 2);
  const radius = Math.min(18, Math.round(Math.min(rw, rh) * 0.28));

  ctx.save();

  // Soft warm highlight inside the ring.
  ctx.fillStyle = "rgba(242, 140, 40, 0.14)";
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, radius);
  ctx.fill();

  // Dark outer halo makes the saffron ring pop on both light and dark apps.
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#1A1F36";
  ctx.lineWidth = strokeWidth + 4;
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, radius);
  ctx.stroke();

  // Thick saffron ring.
  ctx.strokeStyle = "#F28C28";
  ctx.lineWidth = strokeWidth;
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, radius);
  ctx.stroke();

  // Pick a clear direction for the arrow (above the box if room, else below).
  const arrowLen = Math.max(42, Math.round(canvasWidth * 0.08));
  const headSize = Math.max(14, Math.round(canvasWidth * 0.024));
  const targetX = rx + rw / 2;

  let startX = targetX;
  let startY = ry - arrowLen;
  let endX = targetX;
  let endY = ry - 6;

  if (startY < 10) {
    startY = Math.min(canvasHeight - 10, ry + rh + arrowLen);
    endY = ry + rh + 6;
  }

  // Fallback to horizontal arrow if vertical space is very tight.
  if (Math.abs(startY - endY) < 20) {
    startY = ry + rh / 2;
    endY = startY;
    if (rx > arrowLen + 14) {
      startX = rx - arrowLen;
      endX = rx - 6;
    } else {
      startX = Math.min(canvasWidth - 10, rx + rw + arrowLen);
      endX = rx + rw + 6;
    }
  }

  const angle = Math.atan2(endY - startY, endX - startX);

  const drawArrowShape = (color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.moveTo(endX, endY);
    ctx.lineTo(
      endX - headSize * Math.cos(angle - Math.PI / 6),
      endY - headSize * Math.sin(angle - Math.PI / 6)
    );
    ctx.moveTo(endX, endY);
    ctx.lineTo(
      endX - headSize * Math.cos(angle + Math.PI / 6),
      endY - headSize * Math.sin(angle + Math.PI / 6)
    );
    ctx.stroke();
  };

  drawArrowShape("#1A1F36", strokeWidth + 4);
  drawArrowShape("#F28C28", strokeWidth);

  ctx.restore();
}

function ScreenReaderContent() {
  const searchParams = useSearchParams();
  const isSharedLaunch = searchParams.get("shared") === "1";

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const redactedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const handledShareRef = useRef(false);
  const runIdRef = useRef(0);

  const [status, setStatus] = useState<ReaderStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [statusNote, setStatusNote] = useState("");
  const [elapsedSec, setElapsedSec] = useState<number | null>(null);
  const [words, setWords] = useState<OcrWord[]>([]);
  const [redactedCount, setRedactedCount] = useState(0);
  const [query, setQuery] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canvasVersion, setCanvasVersion] = useState(0);

  const processScreenshot = useCallback(async (blob: Blob) => {
    const runId = ++runIdRef.current;

    setStatus("reading");
    setProgress(5);
    setStatusNote("Preparing image on your phone...");
    setElapsedSec(null);
    setWords([]);
    setRedactedCount(0);
    setErrorMessage(null);
    redactedCanvasRef.current = null;

    let worker: Awaited<
      ReturnType<typeof import("tesseract.js")["createWorker"]>
    > | null = null;

    try {
      const img = await loadImageFromBlob(blob);
      if (runId !== runIdRef.current) return;

      // Scale down very wide high-DPI phone screenshots so mobile OCR stays quick.
      const scale =
        img.naturalWidth > MAX_CANVAS_WIDTH
          ? MAX_CANVAS_WIDTH / img.naturalWidth
          : 1;
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));

      // Keep the raw screenshot offscreen until numbers are blacked out.
      const workCanvas = document.createElement("canvas");
      workCanvas.width = width;
      workCanvas.height = height;
      const workCtx = workCanvas.getContext("2d");
      if (!workCtx) {
        throw new Error("Could not prepare canvas on this device.");
      }
      workCtx.drawImage(img, 0, 0, width, height);

      const startedAt = performance.now();
      const { createWorker } = await import("tesseract.js");
      if (runId !== runIdRef.current) return;

      worker = await createWorker("eng", 1, {
        logger: (message) => {
          if (runId !== runIdRef.current) return;
          if (message.status === "recognizing text") {
            const pct = Math.max(15, Math.round((message.progress ?? 0) * 100));
            setProgress(pct);
            setStatusNote(`Reading text (${pct}%)...`);
          } else if (message.status) {
            setStatusNote("Loading text reader...");
          }
        },
      });

      if (runId !== runIdRef.current) {
        await worker.terminate();
        return;
      }

      // Request blocks so Tesseract.js v7 returns word bounding boxes and confidence.
      const ocrResult = await worker.recognize(
        workCanvas,
        {},
        { blocks: true }
      );
      if (runId !== runIdRef.current) return;

      const extractedWords: OcrWord[] = (ocrResult.data.blocks ?? []).flatMap(
        (block) =>
          block.paragraphs.flatMap((paragraph) =>
            paragraph.lines.flatMap((line) =>
              line.words.map((word) => ({
                text: word.text,
                confidence: word.confidence,
                bbox: {
                  x0: word.bbox.x0,
                  y0: word.bbox.y0,
                  x1: word.bbox.x1,
                  y1: word.bbox.y1,
                },
              }))
            )
          )
      );

      // Paint solid black boxes over 4-8 digit numbers before showing the canvas.
      const blackoutBoxes = findBlackoutBoxes(extractedWords);
      workCtx.fillStyle = "#000000";
      for (const box of blackoutBoxes) {
        const boxWidth = Math.max(0, box.x1 - box.x0);
        const boxHeight = Math.max(0, box.y1 - box.y0);
        workCtx.fillRect(box.x0, box.y0, boxWidth, boxHeight);
      }

      redactedCanvasRef.current = workCanvas;
      setWords(extractedWords);
      setRedactedCount(blackoutBoxes.length);
      setElapsedSec(Number(((performance.now() - startedAt) / 1000).toFixed(1)));
      setProgress(100);
      setStatusNote("");
      setStatus("ready");
      setCanvasVersion((prev) => prev + 1);
    } catch (err) {
      if (runId !== runIdRef.current) return;
      const msg =
        err instanceof Error
          ? err.message
          : "Could not read that screenshot. Please try again.";
      setErrorMessage(msg);
      setStatus("error");
    } finally {
      if (worker) {
        await worker.terminate().catch(() => {});
      }
    }
  }, []);

  // When opened via Android's Share Target (/screen?shared=1), load from Cache Storage once then delete it.
  useEffect(() => {
    if (!isSharedLaunch || handledShareRef.current) return;
    handledShareRef.current = true;

    let cancelled = false;

    async function loadSharedImage() {
      if (typeof caches === "undefined") {
        setErrorMessage("Cache storage is unavailable in this browser.");
        setStatus("error");
        return;
      }

      try {
        const cache = await caches.open(SHARED_SCREENSHOT_CACHE);
        const match = await cache.match(SHARED_SCREENSHOT_KEY);
        if (!match) {
          if (!cancelled) {
            setStatusNote(
              "No shared screenshot waiting. Tap Show my screen to pick one."
            );
          }
          return;
        }

        const blob = await match.blob();
        await cache.delete(SHARED_SCREENSHOT_KEY);

        if (!cancelled && blob.size > 0) {
          await processScreenshot(blob);
        }
      } catch {
        if (!cancelled) {
          setErrorMessage("Could not load the shared screenshot.");
          setStatus("error");
        }
      }
    }

    void loadSharedImage();

    return () => {
      cancelled = true;
    };
  }, [isSharedLaunch, processScreenshot]);

  // Cancel any in-flight OCR run if the user leaves the page.
  useEffect(() => {
    return () => {
      runIdRef.current += 1;
    };
  }, []);

  // Compute match whenever OCR finishes or the user edits the "Find button" query.
  const targetResult = useMemo(() => {
    const trimmed = query.trim();
    if (status !== "ready" || !trimmed) return null;

    const phrases = trimmed
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);

    return findTarget(words, phrases);
  }, [query, status, words]);

  // Redraw the blacked-out screenshot (and optional saffron ring + arrow) onto the visible canvas.
  useEffect(() => {
    if (status !== "ready") return;
    const baseCanvas = redactedCanvasRef.current;
    const visibleCanvas = displayCanvasRef.current;
    if (!baseCanvas || !visibleCanvas) return;

    visibleCanvas.width = baseCanvas.width;
    visibleCanvas.height = baseCanvas.height;

    const ctx = visibleCanvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, visibleCanvas.width, visibleCanvas.height);
    ctx.drawImage(baseCanvas, 0, 0);

    if (targetResult?.status === "found" && targetResult.box) {
      drawTargetHighlight(
        ctx,
        targetResult.box,
        visibleCanvas.width,
        visibleCanvas.height
      );
    }
  }, [canvasVersion, status, targetResult]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset input so choosing the exact same screenshot again still fires onChange.
    event.target.value = "";
    if (!file) return;
    void processScreenshot(file);
  };

  return (
    <main className="min-h-screen bg-[#FFF8EE] text-[#1A1F36] px-4 py-5 sm:py-8">
      <div className="mx-auto max-w-xl space-y-5">
        {/* Top bar with home navigation and clear on-device privacy badge */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="Back to BharatByte home"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-[#2B3A8F]/20 bg-white px-4 py-2 text-base font-bold text-[#2B3A8F] shadow-sm transition hover:bg-[#2B3A8F]/5"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>BharatByte</span>
          </Link>

          <span className="inline-flex items-center gap-2 rounded-full bg-[#0E9F8E]/15 px-4 py-2 text-sm font-bold text-[#096E62]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <span>Stays on your phone</span>
          </span>
        </header>

        {/* Hero action card */}
        <section className="rounded-2xl border-2 border-[#2B3A8F]/15 bg-white p-5 shadow-sm space-y-4">
          <h1 className="text-[28px] leading-tight font-extrabold text-[#2B3A8F]">
            Show me your screen
          </h1>
          <p className="text-[18px] leading-relaxed text-[#3B4256]">
            Pick a screenshot or share it from another app. Numbers like OTPs
            and PINs are blacked out on your phone before anything is shown.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Choose screenshot image"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Show my screen"
            className="flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl bg-[#F28C28] px-6 py-4 text-[22px] font-extrabold text-[#1A1F36] shadow-md transition active:scale-[0.99] hover:bg-[#e37d1b]"
          >
            <Camera className="h-7 w-7 shrink-0" aria-hidden="true" />
            <span>Show my screen</span>
          </button>

          {status === "idle" && statusNote && (
            <p className="rounded-xl bg-[#FFF8EE] px-4 py-3 text-[18px] font-semibold text-[#2B3A8F]">
              {statusNote}
            </p>
          )}
        </section>

        {/* OCR Progress state */}
        {status === "reading" && (
          <section
            aria-live="polite"
            className="rounded-2xl border-2 border-[#2B3A8F]/20 bg-white p-6 shadow-sm space-y-4"
          >
            <p className="text-[24px] font-extrabold text-[#2B3A8F]">
              Reading your screen...
            </p>
            <div
              role="progressbar"
              aria-label="Reading screen progress"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-5 w-full overflow-hidden rounded-full bg-[#2B3A8F]/10"
            >
              <div
                className="h-full rounded-full bg-[#0E9F8E] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-[18px] font-semibold text-[#3B4256]">
              {statusNote || `${progress}%`}
            </p>
          </section>
        )}

        {/* Error state */}
        {status === "error" && errorMessage && (
          <section
            role="alert"
            className="rounded-2xl border-2 border-[#F28C28] bg-white p-5 shadow-sm space-y-2"
          >
            <p className="text-[22px] font-extrabold text-[#2B3A8F]">
              Could not read this picture
            </p>
            <p className="text-[18px] text-[#3B4256]">{errorMessage}</p>
          </section>
        )}

        {/* Results: Timing summary, Find button box, blacked-out canvas, and debug words */}
        {status === "ready" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#0E9F8E]/30 bg-white px-4 py-3 shadow-sm">
              <span className="rounded-full bg-[#0E9F8E] px-3 py-1 text-base font-bold text-white">
                {elapsedSec !== null ? `Read in ${elapsedSec}s` : "Done"}
              </span>
              <span className="text-[18px] font-semibold text-[#1A1F36]">
                {words.length} words • {redactedCount} sensitive{" "}
                {redactedCount === 1 ? "number" : "numbers"} hidden
              </span>
            </div>

            {/* Temporary Find button test box */}
            <div className="rounded-2xl border-2 border-[#2B3A8F]/20 bg-white p-5 shadow-sm space-y-3">
              <label
                htmlFor="find-button-input"
                className="block text-[20px] font-extrabold text-[#2B3A8F]"
              >
                Find button
              </label>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#2B3A8F]/60"
                    aria-hidden="true"
                  />
                  <input
                    id="find-button-input"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Type button name (e.g. Video call)"
                    className="min-h-[56px] w-full rounded-xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE] pl-11 pr-4 text-[18px] font-semibold text-[#1A1F36] placeholder:text-[#5A6278] focus:border-[#2B3A8F] focus:outline-none"
                  />
                </div>

                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="flex min-h-[56px] min-w-[56px] items-center justify-center rounded-xl border-2 border-[#2B3A8F]/20 bg-white px-3 font-bold text-[#2B3A8F] hover:bg-[#FFF8EE]"
                  >
                    <X className="h-6 w-6" aria-hidden="true" />
                    <span className="sr-only">Clear</span>
                  </button>
                )}
              </div>

              {targetResult?.status === "found" && (
                <p className="rounded-xl bg-[#0E9F8E]/15 px-4 py-3 text-[18px] font-bold text-[#096E62]">
                  Found on screen ({Math.round(targetResult.confidence)}%
                  confidence)
                </p>
              )}

              {(targetResult?.status === "multiple" ||
                targetResult?.status === "not_found") && (
                <p className="rounded-xl bg-[#F28C28]/20 px-4 py-3 text-[20px] font-extrabold text-[#1A1F36]">
                  Not sure - tell me what you see
                </p>
              )}
            </div>

            {/* Blacked-out screenshot canvas */}
            <div className="rounded-2xl border-2 border-[#2B3A8F]/20 bg-white p-3 shadow-sm">
              <canvas
                ref={displayCanvasRef}
                aria-label="Screenshot with sensitive numbers blacked out"
                className="h-auto w-full rounded-xl"
              />
            </div>

            {/* Small temporary debug list of detected words and confidence */}
            <details
              open
              className="rounded-2xl border border-[#2B3A8F]/15 bg-white p-4 shadow-sm"
            >
              <summary className="cursor-pointer text-[18px] font-bold text-[#2B3A8F]">
                Detected words debug ({words.length})
              </summary>
              <div className="mt-3 flex flex-wrap gap-2">
                {words.map((word, index) => (
                  <span
                    key={`${word.text}-${index}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5DAC5] bg-[#FFF8EE] px-2.5 py-1 text-sm text-[#1A1F36]"
                  >
                    <span className="font-semibold">{word.text}</span>
                    <span className="text-xs font-bold text-[#2B3A8F]">
                      {Math.round(word.confidence)}%
                    </span>
                  </span>
                ))}
              </div>
            </details>
          </section>
        )}
      </div>
    </main>
  );
}

export default function ScreenPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#FFF8EE] p-6 text-[22px] font-bold text-[#2B3A8F]">
          Loading screen reader...
        </main>
      }
    >
      <ScreenReaderContent />
    </Suspense>
  );
}
