/**
 * Full-screen QR + 3-word pairing flow for a family member connecting an elder's phone.
 * Generates the QR code in browser memory via `qrcode` (SVG), counts down from 10:00,
 * polls GET /api/family every 2 seconds (and on visibilitychange) until paired, and stops all timers on close, success, or expiry.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import QRCode from "qrcode";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  Smartphone,
  X,
} from "lucide-react";
import type { PairCreateResponse } from "@/lib/contracts/pairing";
import {
  createPairingCode,
  getFamilyDashboard,
  type FamilyElderSummary,
} from "@/lib/familyClient";

interface PairingScreenProps {
  elder: FamilyElderSummary;
  onClose: () => void;
  onConnected: () => void;
}

type PairingPhase = "loading" | "active" | "connected" | "expired" | "error";

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function PairingScreen({
  elder,
  onClose,
  onConnected,
}: PairingScreenProps) {
  const [phase, setPhase] = useState<PairingPhase>("loading");
  const [pairData, setPairData] = useState<PairCreateResponse | null>(null);
  const [qrSvgDataUrl, setQrSvgDataUrl] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Latest-callback ref so parent re-renders with new closures never restart polling.
  const onConnectedRef = useRef(onConnected);
  useEffect(() => {
    onConnectedRef.current = onConnected;
  }, [onConnected]);

  const issueNewCode = useCallback(async () => {
    setPhase("loading");
    setErrorText(null);
    setPairData(null);
    setQrSvgDataUrl(null);

    const res = await createPairingCode(elder.id);
    if (!res.ok) {
      if (res.code === "rate_limited" || res.status === 429) {
        setErrorText("Please wait a minute and try again.");
      } else {
        setErrorText(res.message);
      }
      setPhase("error");
      return;
    }

    const expiresMs = new Date(res.data.expiresAt).getTime();
    const initialSecs = Math.max(
      0,
      Math.ceil((expiresMs - Date.now()) / 1000)
    );

    try {
      const svg = await QRCode.toString(res.data.qrPayload, {
        type: "svg",
        margin: 2,
        width: 260,
        color: {
          dark: "#2B3A8F",
          light: "#FFFFFF",
        },
      });
      setQrSvgDataUrl(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
    } catch {
      setQrSvgDataUrl(null);
    }

    setPairData(res.data);
    setSecondsLeft(initialSecs);
    setPhase(initialSecs <= 0 ? "expired" : "active");
  }, [elder.id]);

  // Generate the first code when this pairing screen opens.
  useEffect(() => {
    void issueNewCode();
  }, [issueNewCode]);

  // Tick countdown every second while active.
  useEffect(() => {
    if (phase !== "active" || !pairData) return;

    const expiresMs = new Date(pairData.expiresAt).getTime();
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((expiresMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        setPhase("expired");
      }
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [pairData, phase]);

  // Poll GET /api/family every 2 seconds (plus immediately on visibilitychange) while active.
  // Depends only on elder.id and phase so parent re-renders cannot reset the interval.
  useEffect(() => {
    if (phase !== "active") return;

    let cancelled = false;

    const checkPaired = async () => {
      if (cancelled || document.visibilityState === "hidden") return;
      const res = await getFamilyDashboard();
      if (cancelled || !res.ok) return;

      const updated = res.data.elders.find((item) => item.id === elder.id);
      if (updated?.status === "paired") {
        cancelled = true;
        setPhase("connected");
        onConnectedRef.current();
      }
    };

    const poller = setInterval(() => {
      void checkPaired();
    }, 2000);

    const handleVisibility = () => {
      if (document.visibilityState !== "hidden") {
        void checkPaired();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      clearInterval(poller);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [elder.id, phase]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Connect ${elder.displayName}'s phone`}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      className="fixed inset-0 z-50 overflow-y-auto bg-[#FFF8EE] px-4 py-6 text-[#1A1F36]"
    >
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[26px] font-extrabold text-[#2B3A8F]">
            Connect {elder.displayName}&apos;s phone
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pairing screen"
            className="inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl border-2 border-[#2B3A8F]/25 bg-white px-4 py-2 text-[18px] font-bold text-[#2B3A8F]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        {phase === "loading" && (
          <div className="rounded-3xl border-2 border-[#2B3A8F]/15 bg-white p-8 text-center shadow-sm">
            <p className="text-[22px] font-extrabold text-[#2B3A8F]">
              Making a fresh code...
            </p>
            <SlowActionNotice busy className="mt-4" />
          </div>
        )}

        {phase === "error" && (
          <div
            role="alert"
            className="space-y-4 rounded-3xl border-2 border-[#F28C28] bg-white p-6 shadow-sm"
          >
            <p className="text-[22px] font-extrabold text-[#1A1F36]">
              {errorText || "Could not create a pairing code."}
            </p>
            <button
              type="button"
              onClick={() => void issueNewCode()}
              aria-label="Try making code again"
              className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-5 py-3 text-[20px] font-extrabold text-[#1A1F36]"
            >
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              <span>Try again</span>
            </button>
          </div>
        )}

        {phase === "active" && pairData && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-5 rounded-3xl border-2 border-[#2B3A8F]/20 bg-white p-6 text-center shadow-md"
          >
            <div className="inline-flex items-center gap-2 rounded-full bg-[#2B3A8F]/10 px-4 py-1.5 text-[18px] font-extrabold text-[#2B3A8F]">
              <Clock className="h-5 w-5" aria-hidden="true" />
              <span>Expires in {formatCountdown(secondsLeft)}</span>
            </div>

            {qrSvgDataUrl && (
              <div className="mx-auto inline-block rounded-2xl border-2 border-[#2B3A8F]/15 bg-white p-3">
                {/* Generated locally in browser SVG data URL */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrSvgDataUrl}
                  alt={`QR code for ${elder.displayName}`}
                  width={260}
                  height={260}
                  className="h-[240px] w-[240px] sm:h-[260px] sm:w-[260px]"
                />
              </div>
            )}

            <div className="rounded-2xl bg-[#FFF8EE] px-4 py-4">
              <p className="text-[14px] font-bold tracking-wide text-[#475569] uppercase">
                Three-word code
              </p>
              <p
                aria-label="Three word pairing code"
                className="mt-1 break-words text-[32px] leading-tight font-extrabold tracking-wide text-[#2B3A8F]"
              >
                {pairData.wordCode}
              </p>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-[#0E9F8E]/30 bg-[#0E9F8E]/10 p-4 text-left">
              <Smartphone
                className="mt-0.5 h-6 w-6 shrink-0 text-[#096E62]"
                aria-hidden="true"
              />
              <p className="text-[18px] leading-relaxed font-semibold text-[#1A1F36]">
                On {elder.displayName}&apos;s phone, open the camera and point it
                at this code. Or open BharatByte on their phone, go to Connect,
                and enter these three words.
              </p>
            </div>
          </motion.div>
        )}

        {phase === "expired" && (
          <div className="space-y-4 rounded-3xl border-2 border-[#F28C28] bg-white p-6 text-center shadow-sm">
            <p className="text-[24px] font-extrabold text-[#2B3A8F]">
              This code has expired
            </p>
            <button
              type="button"
              onClick={() => void issueNewCode()}
              aria-label="Make a new code"
              className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-5 py-3 text-[20px] font-extrabold text-[#1A1F36] shadow"
            >
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              <span>Make a new code</span>
            </button>
          </div>
        )}

        {phase === "connected" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-5 rounded-3xl border-2 border-[#0E9F8E] bg-white p-7 text-center shadow-md"
          >
            <CheckCircle2
              className="mx-auto h-16 w-16 text-[#0E9F8E]"
              aria-hidden="true"
            />
            <p className="text-[28px] leading-tight font-extrabold text-[#2B3A8F]">
              {elder.displayName}&apos;s phone is connected
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Done"
              className="flex min-h-[56px] w-full items-center justify-center rounded-2xl bg-[#0E9F8E] px-6 py-3 text-[20px] font-extrabold text-[#062B27]"
            >
              Done
            </button>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
