/**
 * "Connecting... this can take a few seconds" notice with a spinner.
 * Appears only when an action (family, pairing or alert) has been busy for
 * more than 1.5 seconds, so a slow network or a waking database never looks frozen.
 */
"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

/** How long an action may run before we reassure the user. */
export const SLOW_ACTION_DELAY_MS = 1500;

/** Returns true once `busy` has stayed true for longer than `delayMs`. */
export function useSlowAction(
  busy: boolean,
  delayMs: number = SLOW_ACTION_DELAY_MS,
): boolean {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!busy) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), delayMs);
    return () => clearTimeout(timer);
  }, [busy, delayMs]);

  return busy && slow;
}

interface SlowActionNoticeProps {
  /** True while the action is running. */
  busy: boolean;
  /** "all" shows en / ta / hi together (e.g. /connect, before the language is known). */
  lang?: Lang | "all";
  className?: string;
}

export function SlowActionNotice({
  busy,
  lang = "en",
  className = "",
}: SlowActionNoticeProps) {
  const slow = useSlowAction(busy);
  if (!slow) return null;

  return (
    <p
      role="status"
      aria-live="polite"
      className={`bg-surface flex items-center gap-3 rounded-control border border-primary/20 px-4 py-3 text-[20px] font-bold text-primary ${className}`}
    >
      <Loader2
        className="h-6 w-6 shrink-0 animate-spin text-primary motion-reduce:animate-none"
        aria-hidden="true"
      />
      <span>
        {lang === "all"
          ? `${MESSAGES.connectingSlow.en} / ${MESSAGES.connectingSlow.ta} / ${MESSAGES.connectingSlow.hi}`
          : MESSAGES.connectingSlow[lang]}
      </span>
    </p>
  );
}
