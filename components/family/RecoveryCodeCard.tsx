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
      className="bg-primary fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain p-4"
    >
      <div className="w-full max-w-lg space-y-5 rounded-card border border-line bg-surface p-6 shadow-soft sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary">
            <KeyRound className="h-8 w-8" aria-hidden="true" />
          </span>
          <h1
            id="recovery-code-title"
            className="font-display text-[28px] leading-tight font-bold text-primary"
          >
            Your recovery code
          </h1>
        </div>

        <p className="text-[20px] leading-relaxed font-medium text-ink">
          Keep this safe. It&apos;s the only way back in if you forget your password.
        </p>

        <p
          data-testid="recovery-code"
          className="rounded-control border border-dashed border-success bg-success/10 px-4 py-5 text-center font-mono text-[24px] font-bold break-all text-success-ink"
        >
          {code}
        </p>

        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Copy recovery code"
          className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-control border border-primary bg-surface px-5 text-[20px] font-bold text-primary transition-colors hover:bg-primary-soft"
        >
          <Copy className="h-6 w-6" aria-hidden="true" />
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>

        <label className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-control bg-page px-4 text-[20px] font-bold text-ink">
          <input
            type="checkbox"
            checked={saved}
            onChange={(e) => setSaved(e.target.checked)}
            className="h-7 w-7 accent-success"
          />
          <span>I have saved it</span>
        </label>

        <button
          type="button"
          disabled={!saved}
          onClick={onContinue}
          aria-label="Continue to family dashboard"
          className="flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-6 text-[22px] font-bold text-white shadow-soft transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span>Continue</span>
          <ArrowRight className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
