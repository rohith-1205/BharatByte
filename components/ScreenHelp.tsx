/**
 * Elder-friendly on-device ScreenHelp view.
 * Flow: run local tesseract.js OCR -> black out 4-8 digit numbers on a canvas copy
 * -> sync the active guide step via screen keywords -> match step.target_words ->
 * draw a thick saffron ring + arrow and speak simple instructions, or fall back to
 * "Tell me what you see" when ambiguous or missing. Never sends images to a server.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  MessageSquare,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { ScreenAskCard, type ScreenAiAnswer } from "@/components/ScreenAskCard";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import type { ScreenBox, ScreenMatch } from "@/lib/contracts/screen";
import { getMe } from "@/lib/elderClient";
import { syncElderFamilyGuides } from "@/lib/elderGuidesCache";
import { getAllGuides } from "@/lib/guides";
import { cleanGuideTitle } from "@/lib/guides/suggestForQuestion";
import {
  formatScreenStepSuggestion,
  formatSeeAllGuides,
  MESSAGES,
} from "@/lib/messages";
import { findBlackoutBoxes } from "@/lib/screen/blackout";
import {
  detectScreenGuide,
  getGuideAppDisplayName,
  isPaymentTargetWord,
  type DetectedScreenGuide,
} from "@/lib/screen/detectApp";
import { findTarget } from "@/lib/screen/findTarget";
import { matchStepScreen } from "@/lib/screen/matchStepScreen";
import {
  MAX_SCREENSHOT_SIDE,
  readScreenshot,
  type OcrDetectedWord,
} from "@/lib/screen/ocr";
import { buildScreenLines, type ScreenLine } from "@/lib/screen/screenLines";
import { getWordBbox } from "@/lib/screen/types";
import { speak } from "@/lib/speech";
import { stopAllAudio } from "@/lib/stopAll";
import type { Guide, Lang } from "@/lib/types";

export interface ScreenHelpProps {
  imageBlob: Blob;
  activeGuide: Guide | null;
  stepIndex: number;
  lang: Lang;
  showDebugWords?: boolean;
  llmAvailable?: boolean;
  sarvamAvailable?: boolean;
  paired?: boolean;
  contacts?: readonly FamilyContactView[];
  onSelectGuide?: (guideId: string, stepIndex?: number) => void;
  onStepSynced?: (newStepIndex: number) => void;
  onNotSure?: (syncedStepIndex: number, joinedOcrText: string) => void;
  onDone?: (syncedStepIndex: number) => void;
  onGoBackStep?: (previousStepIndex: number) => void;
  onBackToGuide?: (syncedStepIndex: number) => void;
  onTellWhatYouSee?: (syncedStepIndex: number, joinedOcrText: string) => void;
  onClose?: () => void;
}

type HelpPhase = "select_guide" | "reading" | "ready" | "error";

/** Decodes and scales an image Blob onto an offscreen canvas (skipping jsdom mocks cleanly). */
async function drawScaledScreenshot(
  blob: Blob,
  trackedUrls?: Set<string>
): Promise<HTMLCanvasElement | null> {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof navigator === "undefined" ||
    /jsdom/i.test(navigator.userAgent) ||
    typeof URL?.createObjectURL !== "function" ||
    typeof Image === "undefined"
  ) {
    return null;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    trackedUrls?.add(objectUrl);
    const image = new Image();
    image.onload = () => {
      trackedUrls?.delete(objectUrl);
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      trackedUrls?.delete(objectUrl);
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode the screenshot."));
    };
    image.src = objectUrl;
  });

  const naturalWidth = Math.max(1, img.naturalWidth);
  const naturalHeight = Math.max(1, img.naturalHeight);
  const longerSide = Math.max(naturalWidth, naturalHeight);
  const scale =
    longerSide > MAX_SCREENSHOT_SIDE ? MAX_SCREENSHOT_SIDE / longerSide : 1;

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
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
  ctx.fillStyle = "rgba(242, 140, 40, 0.14)";
  ctx.beginPath();
  ctx.roundRect?.(rx, ry, rw, rh, radius);
  ctx.fill();

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#1A1F36";
  ctx.lineWidth = strokeWidth + 4;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(rx, ry, rw, rh, radius);
  } else {
    ctx.rect(rx, ry, rw, rh);
  }
  ctx.stroke();

  ctx.strokeStyle = "#F28C28";
  ctx.lineWidth = strokeWidth;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(rx, ry, rw, rh, radius);
  } else {
    ctx.rect(rx, ry, rw, rh);
  }
  ctx.stroke();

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
  const drawArrow = (color: string, width: number) => {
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

  drawArrow("#1A1F36", strokeWidth + 4);
  drawArrow("#F28C28", strokeWidth);
  ctx.restore();
}

export function ScreenHelp({
  imageBlob,
  activeGuide,
  stepIndex,
  lang,
  showDebugWords = false,
  llmAvailable: llmAvailableProp,
  sarvamAvailable: sarvamAvailableProp,
  paired: pairedProp,
  contacts: contactsProp,
  onSelectGuide,
  onStepSynced,
  onNotSure,
  onDone,
  onGoBackStep,
  onBackToGuide,
  onTellWhatYouSee,
  onClose,
}: ScreenHelpProps) {
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const preparedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const pushedHistoryRef = useRef(false);
  const closingRef = useRef(false);
  const runIdRef = useRef(0);
  const stepIndexRef = useRef(stepIndex);
  stepIndexRef.current = stepIndex;

  const callbacksRef = useRef({
    onStepSynced,
    onNotSure,
    onClose,
  });
  callbacksRef.current = { onStepSynced, onNotSure, onClose };

  const [closed, setClosed] = useState(false);

  const [phase, setPhase] = useState<HelpPhase>("reading");
  const [progress, setProgress] = useState(0);
  const [statusNote, setStatusNote] = useState("");
  const [syncedStepIndex, setSyncedStepIndex] = useState(stepIndex);
  const [matchResult, setMatchResult] = useState<ScreenMatch | null>(null);
  const [matchOutcome, setMatchOutcome] = useState<
    "current" | "next" | "neither"
  >("current");
  const [detectedWords, setDetectedWords] = useState<OcrDetectedWord[]>([]);
  const [screenLines, setScreenLines] = useState<ScreenLine[]>([]);
  const [detectedMatch, setDetectedMatch] =
    useState<DetectedScreenGuide | null>(null);
  const [hasCapturedQuestion, setHasCapturedQuestion] = useState(false);
  const [allGuidesOpen, setAllGuidesOpen] = useState(false);
  const [ocrMeta, setOcrMeta] = useState({ ms: 0, blackedOutCount: 0 });
  const [aiTargetWord, setAiTargetWord] = useState<string | null>(null);
  const [joinedText, setJoinedText] = useState("");
  const [spokenText, setSpokenText] = useState("");
  const [englishText, setEnglishText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [canvasRevision, setCanvasRevision] = useState(0);
  const [llmAvailableState, setLlmAvailableState] = useState(false);
  const [sarvamAvailableState, setSarvamAvailableState] = useState(false);
  const [pairedState, setPairedState] = useState(false);
  const [contactsState, setContactsState] = useState<FamilyContactView[]>([]);

  const llmAvailable = llmAvailableProp ?? llmAvailableState;
  const sarvamAvailable = sarvamAvailableProp ?? sarvamAvailableState;
  const paired = pairedProp ?? pairedState;
  const contacts = contactsProp ?? contactsState;

  // When props aren't injected (e.g. standalone tests), discover AI + pairing state
  // only once ScreenHelp reaches a phase that displays the ask-screen options.
  const shouldCheckAskAvailability =
    phase === "select_guide" ||
    (phase === "ready" && matchOutcome === "neither");

  useEffect(() => {
    if (!shouldCheckAskAvailability) return;
    if (llmAvailableProp !== undefined && pairedProp !== undefined) return;

    let cancelled = false;

    if (llmAvailableProp === undefined || sarvamAvailableProp === undefined) {
      void fetch("/api/status", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (data: { llm?: boolean; sarvam?: boolean } | null) => {
            if (cancelled || !data) return;
            if (llmAvailableProp === undefined) {
              setLlmAvailableState(Boolean(data.llm));
            }
            if (sarvamAvailableProp === undefined) {
              setSarvamAvailableState(Boolean(data.sarvam));
            }
          }
        )
        .catch(() => {});
    }

    if (pairedProp === undefined || contactsProp === undefined) {
      void getMe()
        .then((res) => {
          if (cancelled) return;
          if (pairedProp === undefined) {
            setPairedState(res.ok);
          }
          if (contactsProp === undefined) {
            setContactsState(res.ok ? res.data.contacts ?? [] : []);
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [
    contactsProp,
    llmAvailableProp,
    pairedProp,
    sarvamAvailableProp,
    shouldCheckAskAvailability,
  ]);

  // Run local OCR, paint 4-8 digit blackouts on a canvas copy, then either sync
  // the active guide step OR auto-detect the screen & open "Ask about this screen".
  useEffect(() => {
    const runId = ++runIdRef.current;
    setPhase("reading");
    setProgress(5);
    setStatusNote(MESSAGES.readingYourScreen[lang]);
    setMatchResult(null);
    setDetectedWords([]);
    setScreenLines([]);
    setDetectedMatch(null);
    setHasCapturedQuestion(false);
    setAllGuidesOpen(false);
    setAiTargetWord(null);
    setErrorMsg(null);
    preparedCanvasRef.current = null;

    async function analyzeScreen(guide: Guide | null) {
      try {
        const [{ words, ms }, offscreenCanvas] = await Promise.all([
          readScreenshot(imageBlob, (pct, note) => {
            if (runId !== runIdRef.current) return;
            setProgress(pct);
            if (note) setStatusNote(note);
          }),
          drawScaledScreenshot(imageBlob, objectUrlsRef.current).catch(() => null),
        ]);

        if (runId !== runIdRef.current) return;

        // Paint solid black over any 4-8 digit numbers before showing the canvas.
        const blackoutBoxes = findBlackoutBoxes(words);
        const maxWordBottom = words.reduce((max, word) => {
          const b = getWordBbox(word);
          return Math.max(max, b.y1);
        }, 0);
        const imageHeight = offscreenCanvas
          ? offscreenCanvas.height
          : Math.max(800, maxWordBottom);
        const canvas = offscreenCanvas ?? document.createElement("canvas");
        if (!offscreenCanvas) {
          canvas.width = 400;
          canvas.height = imageHeight;
        }
        const ctx =
          typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)
            ? null
            : canvas.getContext?.("2d");
        if (ctx) {
          ctx.fillStyle = "#000000";
          for (const box of blackoutBoxes) {
            ctx.fillRect(
              box.x0,
              box.y0,
              Math.max(0, box.x1 - box.x0),
              Math.max(0, box.y1 - box.y0)
            );
          }
        }
        preparedCanvasRef.current = canvas;

        const ocrJoined = words
          .map((w) => w.text)
          .join(" ")
          .trim();
        const safeLines = buildScreenLines(words, blackoutBoxes, imageHeight);

        setDetectedWords(words);
        setScreenLines(safeLines);
        setJoinedText(ocrJoined);
        setOcrMeta({ ms, blackedOutCount: blackoutBoxes.length });

        // Idle mode: show the blacked-out screenshot + step-aware suggestion (if any) + "Ask about this screen".
        if (!guide) {
          const suggested = detectScreenGuide(words, getAllGuides());
          setDetectedMatch(suggested);
          setMatchResult({
            status: words.length === 0 ? "no_text" : "not_found",
            confidence: 0,
            blackedOutCount: blackoutBoxes.length,
            ms,
          });
          setProgress(100);
          setStatusNote("");
          setPhase("select_guide");
          setCanvasRevision((n) => n + 1);
          void speak(MESSAGES.askAboutScreenVoicePrompt[lang], lang).catch(
            () => {}
          );
          return;
        }

        // Active guide: strict current-or-next check (never jump backwards or skip 2+ steps).
        const guideLang: Lang =
          guide.source === "family" && guide.languages?.[0]
            ? guide.languages[0]
            : lang;

        const decision = matchStepScreen(
          words,
          guide,
          stepIndexRef.current,
          blackoutBoxes.length,
          ms
        );
        const nextStepIndex = decision.targetStepIndex;
        const targetStep = guide.steps[nextStepIndex] ?? guide.steps[0];
        const finalMatch = decision.match;

        let replyLine: string;
        let replyEn: string | null = null;

        if (decision.outcome === "current") {
          replyLine = MESSAGES.screenRightScreen[guideLang];
          if (guideLang !== "en") {
            replyEn = MESSAGES.screenRightScreen.en;
          }
        } else if (decision.outcome === "next") {
          callbacksRef.current.onStepSynced?.(nextStepIndex);
          if (finalMatch.status === "found" && finalMatch.box) {
            replyLine = `${MESSAGES.screenStepFinished[guideLang]} ${targetStep.simple_text[guideLang]} ${MESSAGES.tapCircledButton[guideLang]}`;
            if (guideLang !== "en") {
              replyEn = `${MESSAGES.screenStepFinished.en} ${targetStep.simple_text.en} ${MESSAGES.tapCircledButton.en}`;
            }
          } else {
            replyLine = `${MESSAGES.screenStepFinished[guideLang]} ${targetStep.simple_text[guideLang]}`;
            if (guideLang !== "en") {
              replyEn = `${MESSAGES.screenStepFinished.en} ${targetStep.simple_text.en}`;
            }
          }
        } else {
          replyLine = MESSAGES.screenDifferent[guideLang];
          if (guideLang !== "en") {
            replyEn = MESSAGES.screenDifferent.en;
          }
          callbacksRef.current.onNotSure?.(nextStepIndex, ocrJoined);
        }

        setSyncedStepIndex(nextStepIndex);
        setMatchOutcome(decision.outcome);
        setMatchResult(finalMatch);
        setSpokenText(replyLine);
        setEnglishText(replyEn);
        setProgress(100);
        setStatusNote("");
        setPhase("ready");
        setCanvasRevision((n) => n + 1);

        void speak(replyLine, guideLang).catch(() => {});
      } catch (err) {
        if (runId !== runIdRef.current) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Could not read that screenshot."
        );
        setPhase("error");
      }
    }

    void analyzeScreen(activeGuide);

    return () => {
      runIdRef.current += 1;
    };
  }, [activeGuide, imageBlob, lang]);

  // Draw the blacked-out canvas copy and thick saffron ring+arrow onto the visible canvas.
  useEffect(() => {
    if (phase !== "ready" && phase !== "select_guide") return;
    const baseCanvas = preparedCanvasRef.current;
    const displayCanvas = displayCanvasRef.current;
    if (!baseCanvas || !displayCanvas) return;

    displayCanvas.width = baseCanvas.width;
    displayCanvas.height = baseCanvas.height;

    if (
      typeof navigator !== "undefined" &&
      /jsdom/i.test(navigator.userAgent)
    ) {
      return;
    }

    const ctx = displayCanvas.getContext?.("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, displayCanvas.width, displayCanvas.height);
    if (typeof ctx.drawImage === "function") {
      ctx.drawImage(baseCanvas, 0, 0);
    }

    if (matchResult?.status === "found" && matchResult.box) {
      drawTargetHighlight(
        ctx,
        matchResult.box,
        displayCanvas.width,
        displayCanvas.height
      );
    }
  }, [canvasRevision, matchResult, phase]);

  const handleCloseScreenHelp = useCallback(
    (fromPopstate = false) => {
      if (closingRef.current) return;
      closingRef.current = true;

      for (const url of objectUrlsRef.current) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      }
      objectUrlsRef.current.clear();

      if (preparedCanvasRef.current) {
        preparedCanvasRef.current.width = 0;
        preparedCanvasRef.current.height = 0;
        preparedCanvasRef.current = null;
      }
      if (displayCanvasRef.current) {
        displayCanvasRef.current.width = 0;
        displayCanvasRef.current.height = 0;
      }

      stopAllAudio();
      void speak(MESSAGES.screenHelpClosed[lang], lang).catch(() => {});

      if (!fromPopstate && pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        if (typeof window !== "undefined" && window.history.state?.bbScreenHelp) {
          window.history.back();
        }
      } else {
        pushedHistoryRef.current = false;
      }

      setClosed(true);
      callbacksRef.current.onClose?.();
    },
    [lang]
  );

  const closeHandlerRef = useRef(handleCloseScreenHelp);
  closeHandlerRef.current = handleCloseScreenHelp;

  // Push one history entry so Android Back (popstate) and Escape close ScreenHelp cleanly.
  useEffect(() => {
    closingRef.current = false;
    setClosed(false);

    if (
      typeof window !== "undefined" &&
      typeof window.history?.pushState === "function"
    ) {
      try {
        window.history.pushState(
          { ...(window.history.state ?? {}), bbScreenHelp: true },
          "",
          window.location.href
        );
        pushedHistoryRef.current = true;
      } catch {
        pushedHistoryRef.current = false;
      }
    }

    function onPopState() {
      if (closingRef.current) return;
      pushedHistoryRef.current = false;
      closeHandlerRef.current(true);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeHandlerRef.current(false);
      }
    }

    window.addEventListener("popstate", onPopState);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("keydown", onKeyDown);
      if (!closingRef.current && pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        if (window.history.state?.bbScreenHelp) {
          window.history.back();
        }
      }
    };
  }, [imageBlob]);

  const handleRepeat = useCallback(() => {
    if (!spokenText) return;
    const speakLang: Lang =
      activeGuide?.source === "family" && activeGuide.languages?.[0]
        ? activeGuide.languages[0]
        : lang;
    void speak(spokenText, speakLang).catch(() => {});
  }, [activeGuide, lang, spokenText]);

  const handleAiAnswer = useCallback(
    (answer: ScreenAiAnswer) => {
      const replyLang: Lang =
        answer.replyLang ??
        (activeGuide?.source === "family" && activeGuide.languages?.[0]
          ? activeGuide.languages[0]
          : lang);

      setSpokenText(answer.replyText);
      setEnglishText(null);
      setAiTargetWord(answer.targetText);

      if (answer.targetText) {
        let aiFind = findTarget(detectedWords, [answer.targetText]);
        // If OCR split a ₹ price token (e.g. "Pay" and "₹205"), retry without the price.
        if (aiFind.status !== "found" && answer.targetText.includes("₹")) {
          const withoutPrice = answer.targetText
            .replace(/₹\s*[\d,]+(?:\.\d+)?/g, "")
            .replace(/\s+/g, " ")
            .trim();
          if (withoutPrice) {
            aiFind = findTarget(detectedWords, [withoutPrice]);
          }
        }
        setMatchResult({
          status: aiFind.status,
          box: aiFind.box,
          confidence: aiFind.confidence,
          blackedOutCount: ocrMeta.blackedOutCount,
          ms: ocrMeta.ms,
        });
        setCanvasRevision((n) => n + 1);
      } else {
        setMatchResult({
          status: detectedWords.length === 0 ? "no_text" : "not_found",
          confidence: 0,
          blackedOutCount: ocrMeta.blackedOutCount,
          ms: ocrMeta.ms,
        });
        setCanvasRevision((n) => n + 1);
      }

      void speak(answer.replyText, replyLang).catch(() => {});
    },
    [activeGuide, detectedWords, lang, ocrMeta.blackedOutCount, ocrMeta.ms]
  );

  const hasRing = matchResult?.status === "found" && Boolean(matchResult.box);
  const showPaymentWarning = isPaymentTargetWord(aiTargetWord);
  const allGuides = getAllGuides();
  const activeStep = activeGuide
    ? activeGuide.steps[syncedStepIndex] ?? activeGuide.steps[0]
    : null;
  const activeGuideLang: Lang =
    activeGuide?.source === "family" && activeGuide.languages?.[0]
      ? activeGuide.languages[0]
      : lang;

  if (closed) return null;

  return (
    <section
      aria-label="On-device screen help"
      className="mx-auto w-full max-w-xl space-y-4 rounded-3xl border-2 border-[#2B3A8F]/20 bg-[#FFF8EE] p-4 text-[#1A1F36] shadow-lg sm:p-6"
    >
      {/* Sticky top bar: stays visible while scrolling so Close is always one tap away */}
      <div className="sticky top-0 z-20 -mx-4 -mt-4 flex flex-wrap items-center justify-between gap-2 rounded-t-3xl border-b border-[#2B3A8F]/15 bg-[#FFF8EE]/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:-mt-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#0E9F8E]/15 px-3.5 py-1.5 text-sm font-extrabold text-[#065E53]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <span>Stays on your phone</span>
          </span>

          {activeGuide && phase === "ready" && (
            <>
              <span className="rounded-full bg-[#F28C28] px-3.5 py-1 text-sm font-extrabold text-[#1A1F36]">
                Step {syncedStepIndex + 1} of {activeGuide.steps.length}
              </span>
              <span className="rounded-full border border-[#2B3A8F]/20 bg-white px-3 py-1 text-sm font-extrabold text-[#2B3A8F]">
                {cleanGuideTitle(
                  activeGuide.title[activeGuideLang] || activeGuide.title.en
                )}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => handleCloseScreenHelp(false)}
          aria-label="Close screen help"
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/30 bg-white px-4 py-2 text-[20px] font-extrabold text-[#2B3A8F] shadow-sm transition hover:bg-[#2B3A8F]/5"
        >
          <X className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.closeBtn[lang]}</span>
        </button>
      </div>

      {/* No active guide (OCR already ran): redacted canvas, auto-detected app, Ask card, and guide chips */}
      {phase === "select_guide" && (
        <div className="space-y-4">
          <div className="rounded-2xl border-2 border-[#2B3A8F]/20 bg-white p-2 shadow-sm">
            <canvas
              ref={displayCanvasRef}
              data-has-ring={hasRing ? "true" : "false"}
              aria-label="Screenshot with sensitive numbers blacked out"
              className="h-auto w-full rounded-xl"
            />
          </div>

          <p className="text-[16px] font-bold text-[#2B3A8F]">
            Read in {(ocrMeta.ms / 1000).toFixed(1)}s •{" "}
            {ocrMeta.blackedOutCount} sensitive{" "}
            {ocrMeta.blackedOutCount === 1 ? "number" : "numbers"} hidden
          </p>

          {showPaymentWarning && (
            <div
              role="note"
              className="flex items-start gap-3 rounded-2xl border-2 border-[#F28C28] bg-[#FFF2DF] p-4 text-[#1A1F36]"
            >
              <AlertTriangle
                className="mt-0.5 h-6 w-6 shrink-0 text-[#B45309]"
                aria-hidden="true"
              />
              <p className="text-[20px] leading-snug font-bold">
                {MESSAGES.paymentButtonWarning[lang]}
              </p>
            </div>
          )}

          <ScreenAskCard
            lang={lang}
            screenLines={screenLines}
            appName={
              detectedMatch ? getGuideAppDisplayName(detectedMatch.guide) : null
            }
            llmAvailable={llmAvailable}
            sarvamAvailable={sarvamAvailable}
            paired={paired}
            contacts={contacts}
            onAiAnswer={handleAiAnswer}
            onTellWhatYouSee={() =>
              onTellWhatYouSee?.(syncedStepIndex, joinedText)
            }
            onSelectGuide={onSelectGuide}
            onQuestionStateChange={setHasCapturedQuestion}
            onExit={() => handleCloseScreenHelp(false)}
          />

          {/* Before any question: show ONLY the matched step-screen suggestion if detectScreenGuide found one. */}
          {!hasCapturedQuestion && detectedMatch && (
            <div
              data-testid="screen-step-suggestion"
              className="space-y-3 rounded-2xl border-2 border-[#0E9F8E] bg-[#E6FBF7] p-4 shadow-sm"
            >
              <p className="text-[22px] leading-snug font-extrabold text-[#1A1F36]">
                {formatScreenStepSuggestion(
                  lang,
                  detectedMatch.guide.steps[detectedMatch.stepIndex]?.screen ??
                    "real_app",
                  getGuideAppDisplayName(detectedMatch.guide),
                  cleanGuideTitle(
                    detectedMatch.guide.title[lang] ||
                      detectedMatch.guide.title.en
                  )
                )}
              </p>
              <button
                type="button"
                onClick={() =>
                  onSelectGuide?.(
                    detectedMatch.guide.guide_id,
                    detectedMatch.stepIndex
                  )
                }
                aria-label={`${MESSAGES.startGuideBtn[lang]} ${cleanGuideTitle(
                  detectedMatch.guide.title[lang] ||
                    detectedMatch.guide.title.en
                )}`}
                className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-[#0E9F8E] px-5 py-3 text-[20px] font-extrabold text-[#062B27] shadow-sm transition hover:brightness-95"
              >
                <Play className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>{MESSAGES.startGuideBtn[lang]}</span>
              </button>
            </div>
          )}

          {/* Collapsed by default at the very bottom: "See all guides (N)" */}
          {allGuides.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                aria-expanded={allGuidesOpen}
                aria-label={formatSeeAllGuides(lang, allGuides.length)}
                onClick={() => {
                  const nextOpen = !allGuidesOpen;
                  setAllGuidesOpen(nextOpen);
                  if (nextOpen && paired) {
                    void syncElderFamilyGuides()
                      .then(() => setCanvasRevision((n) => n + 1))
                      .catch(() => {});
                  }
                }}
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2 text-[18px] font-bold text-[#2B3A8F] underline-offset-4 hover:bg-[#2B3A8F]/5 hover:underline"
              >
                <ChevronDown
                  className={`h-5 w-5 shrink-0 transition-transform ${
                    allGuidesOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
                <span>{formatSeeAllGuides(lang, allGuides.length)}</span>
              </button>

              {allGuidesOpen && (
                <div className="mt-3 space-y-3 rounded-2xl border-2 border-[#2B3A8F]/15 bg-white p-4 shadow-sm">
                  {allGuides.map((guide) => {
                    const displayTitle = cleanGuideTitle(
                      guide.title[lang] || guide.title.en
                    );
                    return (
                      <button
                        key={guide.guide_id}
                        type="button"
                        onClick={() => onSelectGuide?.(guide.guide_id, 0)}
                        aria-label={displayTitle}
                        className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border-2 border-[#2B3A8F] bg-white px-5 py-3 text-left text-[20px] font-extrabold text-[#2B3A8F] shadow-sm transition hover:bg-[#2B3A8F]/5"
                      >
                        <span className="inline-flex items-center gap-3">
                          <Sparkles
                            className="h-6 w-6 shrink-0 text-[#F28C28]"
                            aria-hidden="true"
                          />
                          <span>{displayTitle}</span>
                        </span>
                        <span className="text-sm font-bold text-[#0E9F8E]">
                          {MESSAGES.startGuideBtn[lang]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {showDebugWords && (
            <details
              open
              className="rounded-2xl border border-[#2B3A8F]/15 bg-white p-4 shadow-sm"
            >
              <summary className="cursor-pointer text-[18px] font-bold text-[#2B3A8F]">
                Detected words debug ({detectedWords.length}) — {ocrMeta.ms}ms
              </summary>
              <div className="mt-3 flex flex-wrap gap-2">
                {detectedWords.map((word, index) => (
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
          )}
        </div>
      )}

      {/* OCR loading progress */}
      {phase === "reading" && (
        <div
          aria-live="polite"
          className="space-y-4 rounded-2xl border-2 border-[#2B3A8F]/20 bg-white p-6 shadow-sm"
        >
          <p className="text-[24px] font-extrabold text-[#2B3A8F]">
            {MESSAGES.readingYourScreen[lang]}
          </p>
          {lang !== "en" && (
            <p className="text-[18px] font-medium text-[#475569]">
              {MESSAGES.readingYourScreen.en}
            </p>
          )}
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
          {statusNote && (
            <p className="text-[18px] font-semibold text-[#3B4256]">
              {statusNote}
            </p>
          )}
        </div>
      )}

      {/* Error state */}
      {phase === "error" && (
        <div
          role="alert"
          className="space-y-4 rounded-2xl border-2 border-[#F28C28] bg-white p-5 shadow-sm"
        >
          <p className="text-[24px] font-extrabold text-[#2B3A8F]">
            {MESSAGES.screenNotSureButton[lang]}
          </p>
          {errorMsg && (
            <p className="text-[18px] text-[#3B4256]">{errorMsg}</p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onTellWhatYouSee?.(syncedStepIndex, joinedText)}
              aria-label="Tell me what you see"
              className="flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-3 text-[18px] font-extrabold text-[#1A1F36]"
            >
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
              <span>Tell me what you see</span>
            </button>
            <button
              type="button"
              onClick={() => onBackToGuide?.(syncedStepIndex)}
              aria-label="Back to the guide"
              className="flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F] bg-white px-4 py-3 text-[18px] font-extrabold text-[#2B3A8F]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              <span>Back to the guide</span>
            </button>
          </div>
        </div>
      )}

      {/* Ready state: instruction/fallback card, redacted canvas, big action buttons */}
      {phase === "ready" && matchResult && (
        <div className="space-y-4">
          <div
            className={`rounded-2xl border-2 p-5 shadow-sm ${
              hasRing
                ? "border-[#0E9F8E] bg-white"
                : "border-[#F28C28] bg-[#FFF2DF]"
            }`}
          >
            <p className="break-words text-[24px] leading-snug font-extrabold text-[#1A1F36]">
              {spokenText}
            </p>
            {matchOutcome === "neither" && activeGuide && activeStep && (
              <p className="mt-2 break-words text-[20px] leading-snug font-bold text-[#1A1F36]">
                {activeStep.instruction_text[activeGuideLang]}
              </p>
            )}
            {englishText && (
              <p className="mt-1 text-[18px] font-medium text-[#3B4256]">
                {englishText}
              </p>
            )}
            <p className="mt-2 text-[16px] font-bold text-[#2B3A8F]">
              Read in {(matchResult.ms / 1000).toFixed(1)}s •{" "}
              {matchResult.blackedOutCount} sensitive{" "}
              {matchResult.blackedOutCount === 1 ? "number" : "numbers"} hidden
            </p>
          </div>

          <div className="rounded-2xl border-2 border-[#2B3A8F]/20 bg-white p-2 shadow-sm">
            <canvas
              ref={displayCanvasRef}
              data-has-ring={hasRing ? "true" : "false"}
              aria-label="Screenshot with sensitive numbers blacked out"
              className="h-auto w-full rounded-xl"
            />
          </div>

          {showPaymentWarning && (
            <div
              role="note"
              className="flex items-start gap-3 rounded-2xl border-2 border-[#F28C28] bg-[#FFF2DF] p-4 text-[#1A1F36]"
            >
              <AlertTriangle
                className="mt-0.5 h-6 w-6 shrink-0 text-[#B45309]"
                aria-hidden="true"
              />
              <p className="text-[20px] leading-snug font-bold">
                {MESSAGES.paymentButtonWarning[activeGuideLang]}
              </p>
            </div>
          )}

          {matchOutcome === "neither" && activeGuide && activeStep && (
            <ScreenAskCard
              compactActiveGuide
              lang={activeGuideLang}
              screenLines={screenLines}
              appName={getGuideAppDisplayName(activeGuide)}
              llmAvailable={llmAvailable}
              sarvamAvailable={sarvamAvailable}
              paired={paired}
              contacts={contacts}
              initialQuestion={activeStep.simple_text[activeGuideLang]}
              onAiAnswer={handleAiAnswer}
              onTellWhatYouSee={() =>
                onTellWhatYouSee?.(syncedStepIndex, joinedText)
              }
              onExit={() => handleCloseScreenHelp(false)}
            />
          )}

          {/* Action buttons (>= 56px tall, icon + text + aria-label) */}
          {matchOutcome === "neither" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => onTellWhatYouSee?.(syncedStepIndex, joinedText)}
                aria-label="Tell me what you see"
                className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-3 text-[19px] font-extrabold text-[#1A1F36] shadow-sm transition hover:bg-[#e17e1d]"
              >
                <MessageSquare className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Tell me what you see</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const prevIdx = Math.max(0, syncedStepIndex - 1);
                  onGoBackStep?.(prevIdx);
                }}
                aria-label="Go back one step"
                className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-4 py-3 text-[19px] font-extrabold text-white shadow-sm transition hover:bg-[#233078]"
              >
                <RotateCcw className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Go back one step</span>
              </button>

              <button
                type="button"
                onClick={() => onBackToGuide?.(syncedStepIndex)}
                aria-label="Back to the guide"
                className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F] bg-white px-4 py-3 text-[19px] font-extrabold text-[#2B3A8F] shadow-sm transition hover:bg-[#2B3A8F]/5"
              >
                <ArrowLeft className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Back to the guide</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onDone?.(syncedStepIndex)}
                aria-label="Done"
                className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl bg-[#0E9F8E] px-4 py-3 text-[20px] font-extrabold text-[#062B27] shadow-sm transition hover:bg-[#0c8d7e]"
              >
                <Check className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Done</span>
              </button>

              <button
                type="button"
                onClick={handleRepeat}
                aria-label="Repeat"
                className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-4 py-3 text-[20px] font-extrabold text-white shadow-sm transition hover:bg-[#233078]"
              >
                <RotateCcw className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Repeat</span>
              </button>

              <button
                type="button"
                onClick={() => onTellWhatYouSee?.(syncedStepIndex, joinedText)}
                aria-label="Tell me what you see"
                className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-3 text-[19px] font-extrabold text-[#1A1F36] shadow-sm transition hover:bg-[#e17e1d]"
              >
                <MessageSquare className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Tell me what you see</span>
              </button>

              <button
                type="button"
                onClick={() => onBackToGuide?.(syncedStepIndex)}
                aria-label="Back to the guide"
                className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F] bg-white px-4 py-3 text-[19px] font-extrabold text-[#2B3A8F] shadow-sm transition hover:bg-[#2B3A8F]/5"
              >
                <ArrowLeft className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Back to the guide</span>
              </button>
            </div>
          )}

          {showDebugWords && (
            <details
              open
              className="rounded-2xl border border-[#2B3A8F]/15 bg-white p-4 shadow-sm"
            >
              <summary className="cursor-pointer text-[18px] font-bold text-[#2B3A8F]">
                Detected words debug ({detectedWords.length}) — {matchResult.ms}
                ms
              </summary>
              <div className="mt-3 flex flex-wrap gap-2">
                {detectedWords.map((word, index) => (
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
          )}
        </div>
      )}

      {/* Always-reachable exit button at the bottom of the screen-help view */}
      <div className="pt-2">
        <button
          type="button"
          onClick={() => handleCloseScreenHelp(false)}
          aria-label={MESSAGES.imDoneBtn[lang]}
          className="flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#0E9F8E] bg-white px-5 py-3 text-[20px] font-extrabold text-[#065E53] shadow-sm transition hover:bg-[#0E9F8E]/10"
        >
          <Check className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.imDoneBtn[lang]}</span>
        </button>
      </div>
    </section>
  );
}
