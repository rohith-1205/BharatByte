/**
 * Family dashboard navigation: Overview, Parents, Guides, Contacts.
 * One list of buttons that is a left sidebar on large screens and a fixed
 * bottom tab bar on phones (pages add `pb-bottom-nav lg:pb-0` so nothing is hidden).
 */
"use client";

import { BookOpen, Contact, LayoutDashboard, Users, type LucideIcon } from "lucide-react";

export type FamilySection = "overview" | "parents" | "guides" | "contacts";

const SECTIONS: Array<{ id: FamilySection; label: string; icon: LucideIcon }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "parents", label: "Parents", icon: Users },
  { id: "guides", label: "Guides", icon: BookOpen },
  { id: "contacts", label: "Contacts", icon: Contact },
];

export function FamilyNav({
  current,
  onChange,
  unseenAlerts = 0,
}: {
  current: FamilySection;
  onChange: (section: FamilySection) => void;
  unseenAlerts?: number;
}) {
  return (
    <nav
      aria-label="Family dashboard sections"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-6 lg:inset-x-auto lg:bottom-auto lg:self-start lg:rounded-card lg:border lg:p-2 lg:shadow-soft"
    >
      <ul className="mx-auto flex max-w-[560px] gap-1 px-2 py-1 lg:max-w-none lg:flex-col lg:p-0">
        {SECTIONS.map(({ id, label, icon: Icon }) => {
          const active = id === current;
          return (
            <li key={id} className="flex-1">
              <button
                type="button"
                onClick={() => onChange(id)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-control px-2 text-[14px] font-bold transition-colors duration-150 ease-calm lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-[16px] ${
                  active
                    ? "bg-primary-soft text-primary"
                    : "text-muted hover:bg-page hover:text-ink"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
                {id === "overview" && unseenAlerts > 0 && (
                  <span
                    aria-hidden="true"
                    className="rounded-full bg-danger px-1.5 text-[12px] font-bold leading-5 text-white lg:ml-auto"
                  >
                    {unseenAlerts}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
