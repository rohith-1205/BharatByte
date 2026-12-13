/**
 * HeaderBand: the indigo ink top band (#1C2260) with subtle kolam dot texture shared by the
 * elder app, /connect and the family dashboard. With overlap, it leaves 36px at the
 * bottom so the first card can sit on its lower edge (the card uses -mt-[32px]).
 * The elder band stays at or under 120px tall on a 390px phone.
 */
import type { ReactNode } from "react";
import { Kolam } from "@/components/ui/Kolam";

export function HeaderBand({
  overlap = false,
  maxWidth = "max-w-[1120px]",
  children,
}: {
  overlap?: boolean;
  maxWidth?: string;
  children: ReactNode;
}) {
  return (
    <header
      className={`bb-band bb-kolam-dots relative z-40 bg-primary text-white ${
        overlap ? "pb-[36px]" : "pb-3"
      }`}
    >
      {/* Keep the decorative Kolam clipped to the indigo band without clipping header dropdowns. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <Kolam
          size={156}
          color="#FBF3E3"
          opacity={0.2}
          className="pointer-events-none absolute -right-10 -top-10"
        />
      </div>
      <div className={`relative z-10 mx-auto flex ${maxWidth} flex-wrap items-center justify-between gap-2 px-4 pt-[8px] sm:gap-3 sm:px-6 sm:pt-3`}>
        {children}
      </div>
    </header>
  );
}
