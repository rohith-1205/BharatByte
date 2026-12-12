/**
 * Calm full-page message used by app/error.tsx, app/global-error.tsx and
 * app/not-found.tsx: a big friendly line plus a big "Back to home" button,
 * in the elder's saved language (en/ta/hi). Shows no technical details.
 */
"use client";

import { useEffect, useState } from "react";
import { Home, Smile } from "lucide-react";
import { MESSAGES } from "@/lib/messages";
import { loadPrefs } from "@/lib/prefs";
import type { Lang } from "@/lib/types";

interface FriendlyErrorScreenProps {
  kind: "error" | "not_found";
  /** Called instead of a full page load when given (e.g. Next's reset()). */
  onBackToHome?: () => void;
}

export function FriendlyErrorScreen({
  kind,
  onBackToHome,
}: FriendlyErrorScreenProps) {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    setLang(loadPrefs().lang);
  }, []);

  const message =
    kind === "not_found"
      ? MESSAGES.pageNotFound[lang]
      : MESSAGES.somethingWentWrong[lang];

  function goHome() {
    onBackToHome?.();
    // A full navigation always works, even if React state is broken.
    window.location.assign("/");
  }

  return (
    <main className="bg-surface flex min-h-dvh items-center justify-center px-5 py-10 text-ink">
      <section className="w-full max-w-md space-y-6 rounded-card border border-line bg-surface p-8 text-center shadow-soft">
        <div className="bg-primary mx-auto flex h-20 w-20 items-center justify-center rounded-full shadow-soft">
          <Smile className="h-11 w-11 text-white" aria-hidden="true" />
        </div>
        <h1 className="font-display text-[28px] leading-snug font-bold text-primary">
          {message}
        </h1>
        <button
          type="button"
          onClick={goHome}
          aria-label={MESSAGES.backToHomeBtn[lang]}
          className="bg-primary inline-flex min-h-[64px] w-full items-center justify-center gap-3 rounded-control px-6 py-3 text-[22px] font-bold text-white shadow-soft transition-colors hover:bg-primary-hover"
        >
          <Home className="h-7 w-7" aria-hidden="true" />
          <span>{MESSAGES.backToHomeBtn[lang]}</span>
        </button>
      </section>
    </main>
  );
}
