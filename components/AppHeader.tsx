/**
 * Elder top band for "/" and "/practice": white logo + name, a small family
 * connection pill, and the compact language pill — all on the deep indigo band.
 * On "/" the band leaves room for the mic card to overlap its lower edge.
 * Settings, My family and "Show my screen" live in the bottom navigation.
 */
"use client";

import Link from "next/link";
import { Link2, Unlink } from "lucide-react";
import { BharatByteMark } from "@/components/BharatByteMark";
import { LanguagePill } from "@/components/LanguagePill";
import { HeaderBand } from "@/components/ui";
import { formatConnectedToFamily, MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

interface AppHeaderProps {
  lang: Lang;
  /** Family name when this phone is connected; null shows "Not connected". */
  connectedFamilyName?: string | null;
  onSelectLang: (lang: Lang) => void;
  /** Leave room under the band for the mic card to overlap (home screen). */
  overlap?: boolean;
}

const PILL =
  "inline-flex h-[32px] items-center gap-1.5 whitespace-nowrap max-w-full rounded-full border px-2.5 text-[14px] font-bold leading-none";

export function AppHeader({
  lang,
  connectedFamilyName = null,
  onSelectLang,
  overlap = false,
}: AppHeaderProps) {
  return (
    <HeaderBand overlap={overlap}>
      {/* Logo + name, with the status pill under it on phones and beside it on wider screens */}
      <div className="flex min-w-0 flex-col items-start gap-[4px] sm:flex-row sm:items-center sm:gap-4">
        <Link
          href="/"
          aria-label="BharatByte home"
          className="inline-flex h-[36px] items-center gap-2 rounded-control pr-2"
        >
          <BharatByteMark variant="light" className="h-[32px] w-[32px] shrink-0" />
          <span className="font-display text-[calc(22px*var(--text-scale))] font-bold leading-none text-white">
            BharatByte
          </span>
        </Link>

        {connectedFamilyName ? (
          <span className={`${PILL} border-white/20 bg-success-strong text-white`}>
            <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {/* Short on phones; the full "Connected to …" text is always in the page */}
            <span aria-hidden="true" className="sm:hidden">
              {MESSAGES.connectedStatusPill[lang]}
            </span>
            <span className="sr-only sm:not-sr-only">
              {formatConnectedToFamily(lang, connectedFamilyName)}
            </span>
          </span>
        ) : (
          <span className={`${PILL} border-white/25 bg-white/10 text-white`}>
            <Unlink className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{MESSAGES.notConnectedStatusPill[lang]}</span>
          </span>
        )}
      </div>

      <LanguagePill lang={lang} onSelectLang={onSelectLang} className="ml-auto shrink-0" />
    </HeaderBand>
  );
}
