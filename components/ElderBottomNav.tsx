/**
 * Fixed bottom navigation for the elder app: Home, Screen (home only), Family and
 * Settings. Each tab is an icon over a one-line label; the current tab shows its icon
 * in a soft indigo pill with a bold label, the others are muted ink. Full names stay
 * in aria-labels ("Show my screen", "My family"). Pages using it add `pb-bottom-nav`.
 */
"use client";

import Link from "next/link";
import { Camera, Home, Settings as SettingsIcon, Users, type LucideIcon } from "lucide-react";
import { MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

interface ElderBottomNavProps {
  lang: Lang;
  /** Left out on /practice, where the helper sheet has its own "Show my screen". */
  onShowMyScreen?: () => void;
  onOpenMyFamily: () => void;
  onOpenSettings: () => void;
}

const TAB_CLASS =
  "group flex min-h-16 min-w-0 flex-1 flex-col items-center justify-start gap-1 rounded-control px-1 pb-1.5 pt-2 " +
  "text-[min(calc(13px*var(--text-scale)),16px)] leading-tight transition-colors duration-150 ease-calm sm:px-2";

function TabContent({
  icon: Icon,
  label,
  englishLabel,
  active = false,
}: {
  icon: LucideIcon;
  label: string;
  englishLabel?: string;
  active?: boolean;
}) {
  return (
    <>
      <span
        className={`flex h-8 w-14 shrink-0 items-center justify-center rounded-full transition-colors duration-150 ease-calm ${
          active
            ? "bg-primary text-page"
            : "text-muted group-hover:bg-page group-hover:text-ink"
        }`}
      >
        <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
      </span>
      <span
        className={`min-w-0 max-w-full text-center leading-tight ${
          active ? "font-bold text-primary" : "font-medium text-muted group-hover:text-ink"
        }`}
      >
        <span className="block">{label}</span>
        {englishLabel && englishLabel !== label && (
          <span className="block text-[11px] font-medium leading-tight text-muted">
            {englishLabel}
          </span>
        )}
      </span>
    </>
  );
}

export function ElderBottomNav({
  lang,
  onShowMyScreen,
  onOpenMyFamily,
  onOpenSettings,
}: ElderBottomNavProps) {
  return (
    <nav
      aria-label={MESSAGES.navLandmarkAria[lang]}
      className="bb-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(16,24,40,0.06)]"
    >
      <div className="mx-auto flex max-w-[560px] gap-1 px-2 py-1">
        <Link
          href="/"
          aria-current="page"
          aria-label={MESSAGES.navHome[lang]}
          className={TAB_CLASS}
        >
          <TabContent
            icon={Home}
            label={MESSAGES.navHome[lang]}
            englishLabel={lang !== "en" ? MESSAGES.navHome.en : undefined}
            active
          />
        </Link>
        {onShowMyScreen && (
          <button
            type="button"
            onClick={onShowMyScreen}
            aria-label={MESSAGES.showMyScreenAria[lang]}
            className={TAB_CLASS}
          >
            <TabContent
              icon={Camera}
              label={MESSAGES.navShowScreen[lang]}
              englishLabel={lang !== "en" ? MESSAGES.navShowScreen.en : undefined}
            />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenMyFamily}
          aria-label={MESSAGES.myFamilyTitle[lang]}
          className={TAB_CLASS}
        >
          <TabContent
            icon={Users}
            label={MESSAGES.navFamily[lang]}
            englishLabel={lang !== "en" ? MESSAGES.navFamily.en : undefined}
          />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label={MESSAGES.openSettingsAria[lang]}
          className={TAB_CLASS}
        >
          <TabContent
            icon={SettingsIcon}
            label={MESSAGES.navSettings[lang]}
            englishLabel={lang !== "en" ? MESSAGES.navSettings.en : undefined}
          />
        </button>
      </div>
    </nav>
  );
}
