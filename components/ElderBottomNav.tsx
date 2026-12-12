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
  "group flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-control px-1 " +
  "text-[calc(14px*var(--text-scale))] leading-[1.35] transition-colors duration-150 ease-calm";

function TabContent({
  icon: Icon,
  label,
  active = false,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
}) {
  return (
    <>
      <span
        className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-150 ease-calm ${
          active
            ? "bg-primary text-page"
            : "text-muted group-hover:bg-page group-hover:text-ink"
        }`}
      >
        <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
      </span>
      <span
        className={`max-w-full whitespace-nowrap ${
          active ? "font-bold text-primary" : "font-medium text-muted group-hover:text-ink"
        }`}
      >
        {label}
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
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(16,24,40,0.06)]"
    >
      <div className="mx-auto flex max-w-[560px] gap-1 px-2 py-1">
        <Link href="/" aria-current="page" className={TAB_CLASS}>
          <TabContent icon={Home} label={MESSAGES.navHome[lang]} active />
        </Link>
        {onShowMyScreen && (
          <button
            type="button"
            onClick={onShowMyScreen}
            aria-label="Show my screen"
            className={TAB_CLASS}
          >
            <TabContent icon={Camera} label={MESSAGES.navShowScreen[lang]} />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenMyFamily}
          aria-label={MESSAGES.myFamilyTitle[lang]}
          className={TAB_CLASS}
        >
          <TabContent icon={Users} label={MESSAGES.navFamily[lang]} />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className={TAB_CLASS}
        >
          <TabContent icon={SettingsIcon} label={MESSAGES.navSettings[lang]} />
        </button>
      </div>
    </nav>
  );
}
