/**
 * Simulated WhatsApp individual chat screen (WaChat) for "Amma".
 * Includes the clickable top-right Video button (id "video_call_btn").
 */
"use client";

import { ArrowLeft, Video } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface WaChatProps {
  highlightTarget: string | null;
  onStartVideoCall: () => void;
  onBack: () => void;
}

export function WaChat({
  highlightTarget,
  onStartVideoCall,
  onBack,
}: WaChatProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-teal px-3 py-2 text-[#062B27]">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to chats"
          className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl bg-white px-3 py-2 text-[18px] font-bold text-[#1A1F36]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back</span>
        </button>

        <div className="text-center">
          <h3 className="text-[20px] font-extrabold">Amma</h3>
          <p className="text-[18px] font-medium">Online</p>
        </div>

        <HighlightWrap active={highlightTarget === "video_call_btn"}>
          <button
            id="video_call_btn"
            type="button"
            onClick={onStartVideoCall}
            aria-label="Video call"
            className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl bg-white px-3 py-2 text-[18px] font-extrabold text-[#062B27] shadow-sm"
          >
            <Video className="h-6 w-6" aria-hidden="true" />
            <span>Video</span>
          </button>
        </HighlightWrap>
      </div>

      <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <div className="max-w-[85%] rounded-2xl bg-cream p-3 text-[18px] text-[#1A1F36]">
          Good afternoon! Did you have lunch?
        </div>
        <div className="ml-auto max-w-[85%] rounded-2xl bg-teal/20 p-3 text-[18px] text-[#062B27]">
          Yes, calling you on video now!
        </div>
      </div>

      <div className="flex min-h-[56px] items-center rounded-2xl border border-[#1A1F36]/20 bg-white px-4 text-[18px] text-[#1A1F36]/70">
        Type a message
      </div>
    </div>
  );
}
