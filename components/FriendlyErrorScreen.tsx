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
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#FFF8EE] via-[#FFF1DC] to-[#E6FBF7] px-5 py-10 text-[#1A1F36]">
      <section className="w-full max-w-md space-y-6 rounded-3xl border-2 border-indigo/15 bg-white p-8 text-center shadow-xl">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-saffron to-[#FFB347] shadow-md">
          <Smile className="h-11 w-11 text-white" aria-hidden="true" />
        </div>
        <h1 className="text-[26px] leading-snug font-extrabold text-indigo">
          {message}
        </h1>
        <button
          type="button"
          onClick={goHome}
          aria-label={MESSAGES.backToHomeBtn[lang]}
          className="inline-flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-indigo to-teal px-6 py-3 text-[22px] font-extrabold text-white shadow-lg transition hover:brightness-110"
        >
          <Home className="h-7 w-7" aria-hidden="true" />
          <span>{MESSAGES.backToHomeBtn[lang]}</span>
        </button>
      </section>
    </main>
  );
}
