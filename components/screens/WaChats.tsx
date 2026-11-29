/**
 * Simulated WhatsApp chats list screen (WaChats).
 * Displays "Chats", a search bar, and clickable "Amma" chat row (id "chat_row_amma").
 */
"use client";

import { ArrowLeft, MessageCircle, Search, User } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface WaChatsProps {
  highlightTarget: string | null;
  onOpenAmmaChat: () => void;
  onBackHome: () => void;
}

export function WaChats({
  highlightTarget,
  onOpenAmmaChat,
  onBackHome,
}: WaChatsProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-teal px-4 py-3 text-[#062B27]">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-6 w-6" aria-hidden="true" />
          <h3 className="text-[22px] font-extrabold">Chats</h3>
        </div>
        <button
          type="button"
          onClick={onBackHome}
          aria-label="Back to phone home"
          className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl bg-white px-3 py-2 text-[18px] font-bold text-[#1A1F36]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Home</span>
        </button>
      </div>

      <div className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-[#1A1F36]/20 bg-white px-4 py-2">
        <Search className="h-5 w-5 shrink-0 text-[#1A1F36]/70" aria-hidden="true" />
        <span className="text-[18px] text-[#1A1F36]/70">Search chats</span>
      </div>

      <div className="space-y-3">
        <HighlightWrap active={highlightTarget === "chat_row_amma"}>
          <button
            id="chat_row_amma"
            type="button"
            onClick={onOpenAmmaChat}
            className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl border-2 border-teal bg-white px-4 py-3 text-left transition hover:bg-cream"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal/25 text-[#062B27]">
              <User className="h-6 w-6" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[18px] font-extrabold text-[#1A1F36]">
                Amma
              </span>
              <span className="block text-[18px] text-[#1A1F36]/75">
                Call me when you are free
              </span>
            </span>
          </button>
        </HighlightWrap>

        <div className="flex items-center gap-3 rounded-2xl border border-[#1A1F36]/15 bg-white px-4 py-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo/15 text-indigo">
            <User className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[18px] font-extrabold text-[#1A1F36]">Ramesh</p>
            <p className="text-[18px] text-[#1A1F36]/75">Reached home safely</p>
          </div>
        </div>
      </div>
    </div>
  );
}
