/**
 * Calm top bar for "/" and "/practice": logo (links home) on the left; one
 * language switch and a small family-connection chip on the right.
 * Settings, My family and "Show my screen" live in the bottom navigation.
 */
"use client";

import Link from "next/link";
import { Link2, Unlink } from "lucide-react";
import { BharatByteMark } from "@/components/BharatByteMark";
import { Badge, Tabs } from "@/components/ui";
import { formatConnectedToFamily, MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

// Each language is shown in its own script so elders can recognise it.
const LANGUAGE_OPTIONS: Array<{ value: Lang; label: string }> = [
  { value: "en", label: "English" },
  { value: "ta", label: "தமிழ்" },
  { value: "hi", label: "हिन्दी" },
];

interface AppHeaderProps {
  lang: Lang;
  /** Family name when this phone is connected; null shows "Not connected". */
  connectedFamilyName?: string | null;
  onSelectLang: (lang: Lang) => void;
}

export function AppHeader({
  lang,
  connectedFamilyName = null,
  onSelectLang,
}: AppHeaderProps) {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        {/* Logo: always takes the elder back to the home screen */}
        <Link
          href="/"
          aria-label="BharatByte home"
          className="inline-flex min-h-12 items-center gap-2 rounded-control pr-2"
        >
          <BharatByteMark className="h-9 w-9 shrink-0" />
          <span className="text-[calc(22px*var(--text-scale))] font-bold text-primary">
            BharatByte
          </span>
        </Link>

        {/* Small connection chip: status only, My family is in the bottom nav */}
        {connectedFamilyName ? (
          <Badge tone="success" icon={Link2} className="ml-auto">
            {formatConnectedToFamily(lang, connectedFamilyName)}
          </Badge>
        ) : (
          <Badge tone="neutral" icon={Unlink} className="ml-auto">
            {MESSAGES.notConnectedStatusPill[lang]}
          </Badge>
        )}

        <Tabs
          options={LANGUAGE_OPTIONS}
          value={lang}
          onChange={onSelectLang}
          groupLabel="Choose language"
          size="elder"
          className="w-full sm:w-auto"
        />
      </div>
    </header>
  );
}
