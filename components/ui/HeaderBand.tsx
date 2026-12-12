/**
 * HeaderBand: the indigo ink top band (#1C2260) with subtle kolam dot texture shared by the
 * elder app, /connect and the family dashboard. With overlap, it leaves 36px at the
 * bottom so the first card can sit on its lower edge (the card uses -mt-[32px]).
 * The elder band stays at or under 120px tall on a 390px phone.
 */
import type { ReactNode } from "react";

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
      className={`bb-band bb-kolam-dots relative overflow-hidden bg-primary text-white ${
        overlap ? "pb-[36px]" : "pb-3"
      }`}
    >
      <div className={`relative z-10 mx-auto flex ${maxWidth} items-center gap-3 px-4 pt-[8px] sm:px-6 sm:pt-3`}>
        {children}
      </div>
    </header>
  );
}
