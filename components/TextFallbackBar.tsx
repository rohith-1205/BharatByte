/**
 * Reusable elder-friendly text fallback bar ("Type what you want to say")
 * paired with big Done, Repeat, and Help buttons (>= 56px tall with icon + label).
 */
"use client";

import { useState } from "react";
import { Check, HelpCircle, RotateCcw, Send } from "lucide-react";
import { MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

interface TextFallbackBarProps {
  inputId: string;
  lang?: Lang;
  onSubmitText: (text: string) => void;
  onDone: () => void;
  onRepeat: () => void;
  onHelp: () => void;
}

export function TextFallbackBar({
  inputId,
  lang = "en",
  onSubmitText,
  onDone,
  onRepeat,
  onHelp,
}: TextFallbackBarProps) {
  const [text, setText] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    onSubmitText(text);
    setText("");
  }

  return (
    <div className="space-y-3 rounded-control border border-primary/20 bg-page p-3">
      <p className="text-[18px] font-bold text-primary">
        {MESSAGES.typeInsteadHeading[lang]}
      </p>
      <form onSubmit={handleSubmit} className="flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          {MESSAGES.typeInsteadPlaceholder[lang]}
        </label>
        <input
          id={inputId}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type what you want to say"
          className="min-h-[60px] flex-1 rounded-control border border-primary/30 bg-surface px-3 text-[20px] text-ink"
        />
        <button
          type="submit"
          aria-label={MESSAGES.sendTypedAria[lang]}
          className="inline-flex min-h-[60px] items-center gap-1 rounded-control bg-primary px-4 text-[20px] font-bold text-white"
        >
          <Send className="h-5 w-5" aria-hidden="true" />
          <span>{MESSAGES.sendBtn[lang]}</span>
        </button>
      </form>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          aria-label={MESSAGES.doneBtn[lang]}
          onClick={onDone}
          className="inline-flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-control bg-primary px-2 py-2 text-[20px] font-bold text-white hover:bg-primary-hover"
        >
          <Check className="h-5 w-5" aria-hidden="true" />
          <span>{MESSAGES.doneBtn[lang]}</span>
        </button>

        <button
          type="button"
          aria-label={MESSAGES.repeatBtn[lang]}
          onClick={onRepeat}
          className="inline-flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-control border border-primary/25 bg-surface px-2 py-2 text-[20px] font-bold text-ink"
        >
          <RotateCcw className="h-5 w-5 text-primary" aria-hidden="true" />
          <span>{MESSAGES.repeatBtn[lang]}</span>
        </button>

        <button
          type="button"
          aria-label={MESSAGES.helpBtn[lang]}
          onClick={onHelp}
          className="inline-flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-control bg-primary px-2 py-2 text-[20px] font-bold text-white hover:bg-primary-hover"
        >
          <HelpCircle className="h-5 w-5" aria-hidden="true" />
          <span>{MESSAGES.helpBtn[lang]}</span>
        </button>
      </div>
    </div>
  );
}
