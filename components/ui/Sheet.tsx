/**
 * Sheet: a modal panel with a title row and a Close button. On phones it rises from
 * the bottom; on wider screens it sits centred. Used for Settings, My family, About,
 * Devices and other small dialogs. Escape closes it. The title sits on an indigo
 * strip (white title + Close); the body is the warm page tone so white cards stand out.
 */
"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import type { ReactNode } from "react";

export function Sheet({
  title,
  onClose,
  closeLabel = "Close",
  closeAriaLabel,
  ariaLabel,
  size = "md",
  children,
}: {
  title: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  closeAriaLabel?: string;
  ariaLabel?: string;
  size?: "md" | "lg";
  children: ReactNode;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel ?? (typeof title === "string" ? title : undefined)}
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6"
    >
      <div
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-card bg-surface shadow-soft sm:rounded-card ${
          size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg"
        }`}
      >
        <div className="bb-band bb-kolam-dots flex items-center justify-between gap-3 bg-primary px-5 py-2 text-white">
          <h2 className="font-display min-w-0 text-[calc(22px*var(--text-scale))] font-semibold text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeAriaLabel ?? closeLabel}
            className="inline-flex min-h-[60px] shrink-0 items-center gap-2 rounded-control border border-white/30 bg-white/10 px-4 text-[calc(18px*var(--text-scale))] font-bold text-white transition-colors duration-150 ease-calm hover:bg-white/20"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span>{closeLabel}</span>
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain bg-page px-4 py-5 pb-[calc(20px+env(safe-area-inset-bottom))] sm:px-5">
          {children}
        </div>
      </div>
    </div>
  );
}
