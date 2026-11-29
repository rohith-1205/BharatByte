/**
 * Reusable elder-friendly text fallback bar ("Type what you want to say")
 * paired with big Done, Repeat, and Help buttons (>= 56px tall with icon + label).
 */
"use client";

import { useState } from "react";
import { Check, HelpCircle, RotateCcw, Send } from "lucide-react";

interface TextFallbackBarProps {
  inputId: string;
  onSubmitText: (text: string) => void;
  onDone: () => void;
  onRepeat: () => void;
  onHelp: () => void;
}

export function TextFallbackBar({
  inputId,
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
    <div className="space-y-3 rounded-2xl border-2 border-indigo/20 bg-cream p-3">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          Type what you want to say
        </label>
        <input
          id={inputId}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type what you want to say"
          className="min-h-[56px] flex-1 rounded-2xl border-2 border-indigo/30 bg-white px-3 text-[18px] text-[#1A1F36]"
        />
        <button
          type="submit"
          aria-label="Send typed message"
          className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl bg-indigo px-4 text-[18px] font-bold text-white"
        >
          <Send className="h-5 w-5" aria-hidden="true" />
          <span>Send</span>
        </button>
      </form>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={onDone}
          className="inline-flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-teal px-2 py-2 text-[18px] font-extrabold text-[#062B27]"
        >
          <Check className="h-5 w-5" aria-hidden="true" />
          <span>Done</span>
        </button>

        <button
          type="button"
          onClick={onRepeat}
          className="inline-flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-indigo/25 bg-white px-2 py-2 text-[18px] font-bold text-[#1A1F36]"
        >
          <RotateCcw className="h-5 w-5 text-indigo" aria-hidden="true" />
          <span>Repeat</span>
        </button>

        <button
          type="button"
          onClick={onHelp}
          className="inline-flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-saffron px-2 py-2 text-[18px] font-extrabold text-[#1A1F36]"
        >
          <HelpCircle className="h-5 w-5" aria-hidden="true" />
          <span>Help</span>
        </button>
      </div>
    </div>
  );
}
