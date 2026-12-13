/**
 * Family dashboard navigation: Overview, Parents, Guides, Contacts.
 * Fixed bottom tab bar on phones (`pb-bottom-nav`); deep indigo ink sidebar with
 * kolam dot texture, inline Kolam motif, and Fraunces wordmark on lg+ screens.
 */
"use client";

import { BookOpen, Contact, LayoutDashboard, Users, type LucideIcon } from "lucide-react";
import { BharatByteMark } from "@/components/BharatByteMark";
import { Kolam } from "@/components/ui/Kolam";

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
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-6 lg:inset-x-auto lg:bottom-auto lg:self-start lg:overflow-hidden lg:rounded-card lg:border lg:border-primary-deep lg:bg-primary lg:bb-kolam-dots lg:p-3 lg:text-white lg:shadow-soft"
    >
      <div className="relative mb-3 hidden items-center gap-2 border-b border-white/15 pb-3 lg:flex">
        <BharatByteMark variant="light" className="h-6 w-6 shrink-0" />
        <span className="font-display text-[18px] font-bold text-white">BharatByte</span>
        <Kolam
          size={64}
          color="#FBF3E3"
          opacity={0.2}
          className="pointer-events-none absolute -right-4 -top-4"
        />
      </div>
      <ul className="mx-auto flex max-w-[560px] gap-1 px-2 py-1 lg:max-w-none lg:flex-col lg:p-0">
        {SECTIONS.map(({ id, label, icon: Icon }) => {
          const active = id === current;
          return (
            <li key={id} className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onChange(id)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 w-full flex-col items-center justify-start gap-1 rounded-control px-1.5 pb-1.5 pt-2 text-[14px] font-bold transition-[colors,transform] duration-100 ease-out active:scale-[0.98] motion-reduce:transform-none lg:min-h-11 lg:flex-row lg:items-center lg:justify-start lg:gap-3 lg:px-3 lg:py-2 lg:text-[16px] ${
                  active
                    ? "bg-primary-soft text-primary lg:bg-white/15 lg:text-white"
                    : "text-muted hover:bg-page hover:text-ink lg:text-white/80 lg:hover:bg-white/10 lg:hover:text-white"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
                {id === "overview" && unseenAlerts > 0 && (
                  <span
                    aria-hidden="true"
                    className="rounded-full bg-danger px-2 text-[12px] font-bold leading-5 text-white lg:ml-auto"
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
