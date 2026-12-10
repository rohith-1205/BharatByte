/**
 * Fixed bottom navigation for the elder app: Home, Show screen (home only), My family
 * and Settings. Four 64px tabs, each an icon with a text label, above the phone's
 * safe area. Pages using it add the `pb-bottom-nav` class so content is never hidden.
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
  "flex min-h-16 flex-1 flex-col items-center justify-center gap-1 rounded-control px-1 " +
  "text-[calc(15px*var(--text-scale))] font-bold leading-tight transition-colors duration-150 ease-calm " +
  "hover:bg-primary-soft active:bg-primary-soft";

function TabContent({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <>
      <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
      <span className="text-center">{label}</span>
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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex max-w-[560px] gap-1 px-2 py-1">
        <Link
          href="/"
          aria-current="page"
          className={`${TAB_CLASS} text-primary`}
        >
          <TabContent icon={Home} label={MESSAGES.navHome[lang]} />
        </Link>
        {onShowMyScreen && (
          <button
            type="button"
            onClick={onShowMyScreen}
            aria-label="Show my screen"
            className={`${TAB_CLASS} text-muted hover:text-ink`}
          >
            <TabContent icon={Camera} label={MESSAGES.navShowScreen[lang]} />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenMyFamily}
          aria-label={MESSAGES.myFamilyTitle[lang]}
          className={`${TAB_CLASS} text-muted hover:text-ink`}
        >
          <TabContent icon={Users} label={MESSAGES.myFamilyTitle[lang]} />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className={`${TAB_CLASS} text-muted hover:text-ink`}
        >
          <TabContent icon={SettingsIcon} label={MESSAGES.navSettings[lang]} />
        </button>
      </div>
    </nav>
  );
}
