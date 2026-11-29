/**
 * Floating 64px saffron helper bubble over the simulated phone screen.
 * Shows the BharatByte mark and a gentle pulsing "Stuck? Tap and speak." tooltip
 * on first load. Supports Framer Motion drag within phone container bounds.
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
    <div className="pointer-events-none absolute inset-x-4 bottom-5 z-20 flex items-end justify-end gap-2.5">
      {showTooltip && (
        <motion.div
          role="status"
          animate={{ scale: [1, 1.03, 1] }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-auto rounded-2xl border-2 border-indigo bg-white px-3.5 py-2 text-[16px] font-extrabold text-indigo shadow-lg"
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
        className="pointer-events-auto flex h-16 w-16 shrink-0 cursor-grab items-center justify-center rounded-full border-4 border-white bg-saffron shadow-xl active:cursor-grabbing"
      >
        <BharatByteMark className="h-9 w-9" />
      </motion.button>
    </div>
  );
}
