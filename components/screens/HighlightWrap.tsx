/**
 * Framer Motion pulsing saffron (#F28C28) glow ring wrapper.
 * Highlights the target control matching the active guide step's highlightTarget.
 */
"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";

interface HighlightWrapProps {
  active: boolean;
  children: ReactNode;
}

export function HighlightWrap({ active, children }: HighlightWrapProps) {
  return (
    <motion.div
      data-highlighted={active ? "true" : "false"}
      className="rounded-2xl"
      animate={
        active
          ? {
              boxShadow: [
                "0 0 0 3px #F28C28, 0 0 0 6px rgba(242, 140, 40, 0.38)",
                "0 0 0 4px #F28C28, 0 0 0 12px rgba(242, 140, 40, 0.14)",
                "0 0 0 3px #F28C28, 0 0 0 6px rgba(242, 140, 40, 0.38)",
              ],
            }
          : { boxShadow: "0 0 0 0px rgba(242, 140, 40, 0)" }
      }
      transition={
        active
          ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" }
          : { duration: 0.2 }
      }
    >
      {children}
    </motion.div>
  );
}
