/**
 * Framer Motion pulsing saffron (#F28C28) glow ring wrapper.
 * Adds both an animated glow and a dashed outline + "Tap here" badge so
 * highlighting never relies on colour alone, and scrolls the active target
 * inside the phone viewport so it sits cleanly above the bottom sheet.
 */
"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ArrowDown } from "lucide-react";
import { motion } from "framer-motion";

interface HighlightWrapProps {
  active: boolean;
  children: ReactNode;
}

export function HighlightWrap({ active, children }: HighlightWrapProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const node = wrapRef.current;
    if (!node) return;

    const scrollParent = node.closest(
      '[data-phone-scroll="true"]'
    ) as HTMLElement | null;

    if (scrollParent && typeof scrollParent.scrollTo === "function") {
      const targetTop = Math.max(0, node.offsetTop - 16);
      scrollParent.scrollTo({ top: targetTop, behavior: "smooth" });
      return;
    }

    node.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }, [active]);

  return (
    <motion.div
      ref={wrapRef}
      data-highlighted={active ? "true" : "false"}
      className={`relative rounded-2xl ${
        active ? "border-2 border-dashed border-indigo p-0.5" : ""
      }`}
      animate={
        active
          ? {
              boxShadow: [
                "0 0 0 3px #F28C28, 0 0 0 6px rgba(242, 140, 40, 0.35)",
                "0 0 0 4px #F28C28, 0 0 0 11px rgba(242, 140, 40, 0.14)",
                "0 0 0 3px #F28C28, 0 0 0 6px rgba(242, 140, 40, 0.35)",
              ],
            }
          : { boxShadow: "0 0 0 0px rgba(242, 140, 40, 0)" }
      }
      transition={
        active
          ? { duration: 1.6, repeat: Infinity, ease: "easeInOut" }
          : { duration: 0.2 }
      }
    >
      {active && (
        <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-indigo px-2.5 py-0.5 text-[14px] font-extrabold text-white">
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
          <span>Tap here</span>
        </span>
      )}
      {children}
    </motion.div>
  );
}
