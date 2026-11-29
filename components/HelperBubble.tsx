/**
 * Floating 64px saffron helper bubble over the simulated phone screen.
 * Displays the BharatByte SVG mark, visible "Help" text label, and a gentle
 * pulsing "Stuck? Tap and speak." tooltip on first load.
 */
"use client";

import { useRef, type RefObject } from "react";
import { motion } from "framer-motion";
import { BharatByteMark } from "@/components/BharatByteMark";

interface HelperBubbleProps {
  constraintsRef: RefObject<HTMLDivElement | null>;
  showTooltip?: boolean;
  onOpen: () => void;
}

export function HelperBubble({
  constraintsRef,
  showTooltip = true,
  onOpen,
}: HelperBubbleProps) {
  const wasDraggedRef = useRef(false);

  return (
    <div className="pointer-events-none absolute inset-x-4 bottom-5 z-20 flex items-end justify-end gap-2">
      {showTooltip && (
        <motion.div
          role="status"
          animate={{ scale: [1, 1.03, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          className="type-chip pointer-events-auto rounded-2xl border border-[#E5DAC5] bg-white px-4 py-2 font-extrabold text-indigo shadow-[0_4px_14px_rgba(43,58,143,0.12)]"
        >
          Stuck? Tap and speak.
        </motion.div>
      )}

      <motion.button
        type="button"
        aria-label="Open BharatByte voice helper"
        drag
        dragConstraints={constraintsRef}
        dragElastic={0.08}
        dragMomentum={false}
        whileTap={{ scale: 0.94 }}
        onDragStart={() => {
          wasDraggedRef.current = true;
        }}
        onDragEnd={() => {
          setTimeout(() => {
            wasDraggedRef.current = false;
          }, 0);
        }}
        onClick={() => {
          if (!wasDraggedRef.current) {
            onOpen();
          }
        }}
        className="pointer-events-auto flex h-16 w-16 shrink-0 cursor-grab flex-col items-center justify-center rounded-full border-4 border-white bg-saffron text-[#1A1F36] shadow-xl active:cursor-grabbing"
      >
        <BharatByteMark className="h-7 w-7" />
        <span className="text-[11px] font-extrabold leading-none text-[#1A1F36]">
          Help
        </span>
      </motion.button>
    </div>
  );
}
