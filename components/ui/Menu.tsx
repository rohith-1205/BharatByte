/**
 * Menu: a "More" button that opens a small list of actions (the "…" menu).
 * Closes on Escape, on an outside click, and after an action runs.
 * The list opens under the button's right edge; if that would push it off the
 * left side of the screen (e.g. the button wrapped to the left on a phone),
 * it opens under the left edge instead.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { MoreHorizontal, type LucideIcon } from "lucide-react";

export interface MenuItem {
  label: string;
  ariaLabel?: string;
  icon: LucideIcon;
  onSelect: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
}

/** Width of the open list (Tailwind w-60) and the gap we keep from the screen edge. */
const MENU_WIDTH_PX = 240;
const SCREEN_EDGE_GAP_PX = 8;

export function Menu({
  triggerLabel = "More",
  triggerAriaLabel,
  items,
}: {
  triggerLabel?: string;
  triggerAriaLabel: string;
  items: MenuItem[];
}) {
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={triggerAriaLabel}
        onClick={() => {
          if (!open && rootRef.current) {
            // Would a right-aligned list (w-60 = 240px) run past the screen's left edge?
            const buttonRight = rootRef.current.getBoundingClientRect().right;
            setAlignLeft(buttonRight - MENU_WIDTH_PX < SCREEN_EDGE_GAP_PX);
          }
          setOpen((v) => !v);
        }}
        className="inline-flex min-h-11 items-center gap-2 rounded-control border border-line bg-surface px-3 text-[16px] font-bold text-ink transition-colors duration-150 ease-calm hover:border-primary hover:text-primary"
      >
        <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        <span>{triggerLabel}</span>
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute ${alignLeft ? "left-0" : "right-0"} z-30 mt-1 w-60 rounded-card border border-line bg-surface p-1 shadow-soft`}
        >
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                aria-label={item.ariaLabel ?? item.label}
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`flex min-h-11 w-full items-center gap-3 rounded-[6px] px-3 text-left text-[16px] font-bold transition-colors hover:bg-page disabled:opacity-50 ${
                  item.tone === "danger" ? "text-danger-ink" : "text-ink"
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
