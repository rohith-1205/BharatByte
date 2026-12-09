/**
 * Calm offline banner shown on every page while the browser is offline:
 * "You're offline. Your guides still work; family features need internet."
 * Listens to the window "online"/"offline" events and hides itself when back online.
 */
"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { MESSAGES } from "@/lib/messages";
import { loadPrefs } from "@/lib/prefs";
import type { Lang } from "@/lib/types";

/** True while the browser reports it is online (defaults to true on the server). */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return online;
}

export function OfflineBanner({ lang }: { lang?: Lang }) {
  const online = useOnlineStatus();
  // Use the elder's saved language when no language is passed in.
  const [savedLang, setSavedLang] = useState<Lang>("en");
  useEffect(() => {
    setSavedLang(loadPrefs().lang);
  }, []);

  if (online) return null;

  const shownLang = lang ?? savedLang;
  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-[60] flex w-full items-center justify-center gap-3 bg-gradient-to-r from-indigo to-[#3D4FB5] px-4 py-3 text-center text-[18px] font-bold text-white shadow-md"
    >
      <WifiOff className="h-6 w-6 shrink-0 text-[#FFD27A]" aria-hidden="true" />
      <span>{MESSAGES.offlineBanner[shownLang]}</span>
    </div>
  );
}
