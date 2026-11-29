/**
 * Simulated UberHome screen inside the practice phone.
 * Shows a map preview, clickable "Where to?" button (id "where_to"), and recent places.
 */
"use client";

import { ArrowLeft, Car, MapPin, Search } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface UberHomeProps {
  highlightTarget: string | null;
  onTapWhereTo: () => void;
  onBackHome: () => void;
}

export function UberHome({
  highlightTarget,
  onTapWhereTo,
  onBackHome,
}: UberHomeProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#1A1F36] px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <Car className="h-6 w-6" aria-hidden="true" />
          <h3 className="text-[22px] font-extrabold">Ride</h3>
        </div>
        <button
          type="button"
          onClick={onBackHome}
          aria-label="Back to phone home"
          className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl bg-white px-3 py-2 text-[18px] font-bold text-[#1A1F36]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Home</span>
        </button>
      </div>

      <div className="flex h-28 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#1A1F36]/30 bg-white text-center">
        <MapPin className="h-8 w-8 text-indigo" aria-hidden="true" />
        <p className="mt-1 text-[18px] font-semibold text-[#1A1F36]/80">
          Pickup: Anna Nagar (simulated map)
        </p>
      </div>

      <HighlightWrap active={highlightTarget === "where_to"}>
        <button
          id="where_to"
          type="button"
          onClick={onTapWhereTo}
          className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border-2 border-[#1A1F36] bg-white px-4 py-3 text-left text-[20px] font-extrabold text-[#1A1F36]"
        >
          <Search className="h-6 w-6 shrink-0 text-indigo" aria-hidden="true" />
          <span>Where to?</span>
        </button>
      </HighlightWrap>

      <div className="space-y-2 rounded-2xl bg-white p-4">
        <p className="text-[18px] font-bold text-[#1A1F36]/80">Recent</p>
        <p className="text-[18px] font-semibold text-[#1A1F36]">
          Apollo Hospital, Greams Road
        </p>
      </div>
    </div>
  );
}
