/**
 * Full-screen card that shows a family's recovery code ONCE, with Copy and an
 * "I have saved it" tick that must be checked before continuing.
 */
"use client";

import { useState } from "react";
import { ArrowRight, Copy, KeyRound } from "lucide-react";

export function RecoveryCodeCard({
  code,
  onContinue,
}: {
  code: string;
  onContinue: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false); // Clipboard blocked: the code is still on screen to write down.
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-code-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-gradient-to-br from-[#2B3A8F] via-[#2B3A8F] to-[#0E9F8E] p-4"
    >
      <div className="w-full max-w-lg space-y-5 rounded-3xl border-4 border-[#F28C28] bg-white p-6 shadow-2xl sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#F28C28] text-white">
            <KeyRound className="h-8 w-8" aria-hidden="true" />
          </span>
          <h1
            id="recovery-code-title"
            className="text-[28px] leading-tight font-extrabold text-[#2B3A8F]"
          >
            Your recovery code
          </h1>
        </div>

        <p className="text-[20px] leading-relaxed font-semibold text-[#1A1F36]">
          Keep this safe. It&apos;s the only way back in if you forget your password.
        </p>

        <p
          data-testid="recovery-code"
          className="rounded-2xl border-2 border-dashed border-[#0E9F8E] bg-[#0E9F8E]/10 px-4 py-5 text-center font-mono text-[24px] font-extrabold tracking-wide break-all text-[#065E53]"
        >
          {code}
        </p>

        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Copy recovery code"
          className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F] bg-white px-5 text-[20px] font-extrabold text-[#2B3A8F] transition hover:bg-[#2B3A8F]/5"
        >
          <Copy className="h-6 w-6" aria-hidden="true" />
          <span>{copied ? "Copied!" : "Copy"}</span>
        </button>

        <label className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-2xl bg-[#FFF8EE] px-4 text-[20px] font-bold text-[#1A1F36]">
          <input
            type="checkbox"
            checked={saved}
            onChange={(e) => setSaved(e.target.checked)}
            className="h-7 w-7 accent-[#0E9F8E]"
          />
          <span>I have saved it</span>
        </label>

        <button
          type="button"
          disabled={!saved}
          onClick={onContinue}
          aria-label="Continue to family dashboard"
          className="flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-6 text-[22px] font-extrabold text-[#1A1F36] shadow-md transition hover:bg-[#e17e1d] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span>Continue</span>
          <ArrowRight className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
