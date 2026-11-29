/**
 * Simulated camera and microphone permission prompt (WaPermission).
 * Contains the clickable "Allow" button (id "allow_btn") and "Don't allow".
 */
"use client";

import { Camera, Check, Mic, X } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface WaPermissionProps {
  highlightTarget: string | null;
  onAllow: () => void;
  onDeny: () => void;
}

export function WaPermission({
  highlightTarget,
  onAllow,
  onDeny,
}: WaPermissionProps) {
  return (
    <div className="flex min-h-[420px] flex-col justify-center">
      <div className="space-y-4 rounded-3xl border-2 border-indigo bg-white p-5 shadow-md">
        <div className="flex items-center gap-3 text-indigo">
          <Camera className="h-7 w-7" aria-hidden="true" />
          <Mic className="h-7 w-7" aria-hidden="true" />
          <h3 className="text-[20px] font-extrabold">Permission needed</h3>
        </div>

        <p className="text-[18px] font-medium text-[#1A1F36]">
          Allow Camera and Microphone so Amma can see and hear you on the video
          call?
        </p>

        <HighlightWrap active={highlightTarget === "allow_btn"}>
          <button
            id="allow_btn"
            type="button"
            onClick={onAllow}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-teal px-5 py-3 text-[18px] font-extrabold text-[#062B27] shadow-sm"
          >
            <Check className="h-6 w-6" aria-hidden="true" />
            <span>Allow</span>
          </button>
        </HighlightWrap>

        <button
          type="button"
          onClick={onDeny}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#1A1F36]/25 bg-cream px-5 py-3 text-[18px] font-bold text-[#1A1F36]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
          <span>Don&apos;t allow</span>
        </button>
      </div>
    </div>
  );
}
