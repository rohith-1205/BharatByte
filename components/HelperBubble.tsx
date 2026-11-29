/**
 * Floating 64px saffron helper bubble over the simulated phone screen.
 * Supports Framer Motion drag within the phone container bounds; tap/click opens BottomSheet.
 */
"use client";

import { useRef, type RefObject } from "react";
import { Mic } from "lucide-react";
import { motion } from "framer-motion";

interface HelperBubbleProps {
  constraintsRef: RefObject<HTMLDivElement | null>;
  onOpen: () => void;
}

export function HelperBubble({ constraintsRef, onOpen }: HelperBubbleProps) {
  const wasDraggedRef = useRef(false);

  return (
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
      className="absolute bottom-5 right-5 z-20 flex h-16 w-16 cursor-grab flex-col items-center justify-center rounded-full border-4 border-white bg-saffron text-[#1A1F36] shadow-xl active:cursor-grabbing"
    >
      <Mic className="h-6 w-6" aria-hidden="true" />
      <span aria-hidden="true" className="text-[12px] font-extrabold leading-none">
        Help
      </span>
    </motion.button>
  );
}
