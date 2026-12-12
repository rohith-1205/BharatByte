/**
 * Floating 64px indigo helper bubble over the simulated phone screen.
 * Displays the BharatByte SVG mark, visible "Help" text label, and a
 * "Stuck? Tap and speak." tooltip on first load.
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
          className="type-chip pointer-events-auto rounded-control border border-line bg-surface px-4 py-2 font-bold text-primary shadow-soft"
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
        whileTap={{ scale: 0.97 }}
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
        className="pointer-events-auto flex h-16 w-16 shrink-0 cursor-grab flex-col items-center justify-center rounded-full border border-white bg-primary text-white shadow-soft transition-colors hover:bg-primary-hover active:cursor-grabbing"
      >
        <BharatByteMark className="h-7 w-7" variant="light" />
        <span className="text-[12px] font-bold leading-none text-white">
          Help
        </span>
      </motion.button>
    </div>
  );
}
