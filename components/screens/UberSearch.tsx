/**
 * Simulated Uber destination search screen (UberSearch).
 * Lets the user type a destination and tap the matching place (id "destination_result").
 */
"use client";

import { useState } from "react";
import { ArrowLeft, MapPin, Search } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface UberSearchProps {
  highlightTarget: string | null;
  onSelectDestination: () => void;
  onBack: () => void;
}

export function UberSearch({
  highlightTarget,
  onSelectDestination,
  onBack,
}: UberSearchProps) {
  const [query, setQuery] = useState("Apollo Hospital");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Uber home"
          className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl border border-[#1A1F36]/25 bg-white px-4 py-2 text-[18px] font-bold text-[#1A1F36]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back</span>
        </button>
        <h3 className="text-[22px] font-extrabold text-[#1A1F36]">
          Destination
        </h3>
      </div>

      <div className="flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#1A1F36]/30 bg-white px-4">
        <Search className="h-5 w-5 shrink-0 text-indigo" aria-hidden="true" />
        <label htmlFor="uber-dest-input" className="sr-only">
          Destination search
        </label>
        <input
          id="uber-dest-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-h-[48px] w-full bg-transparent text-[18px] font-semibold text-[#1A1F36] focus:outline-none"
        />
      </div>

      <div className="space-y-3">
        <HighlightWrap active={highlightTarget === "destination_result"}>
          <button
            id="destination_result"
            type="button"
            onClick={onSelectDestination}
            className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl border-2 border-indigo bg-white px-4 py-3 text-left"
          >
            <MapPin className="h-6 w-6 shrink-0 text-indigo" aria-hidden="true" />
            <span>
              <span className="block text-[18px] font-extrabold text-[#1A1F36]">
                Apollo Hospital, Greams Road
              </span>
              <span className="block text-[18px] text-[#1A1F36]/75">
                Thousand Lights, Chennai
              </span>
            </span>
          </button>
        </HighlightWrap>

        <div className="flex items-center gap-3 rounded-2xl border border-[#1A1F36]/15 bg-white px-4 py-3">
          <MapPin className="h-6 w-6 shrink-0 text-[#1A1F36]/60" aria-hidden="true" />
          <div>
            <p className="text-[18px] font-bold text-[#1A1F36]">
              Anna Nagar Tower Park
            </p>
            <p className="text-[18px] text-[#1A1F36]/75">Anna Nagar, Chennai</p>
          </div>
        </div>
      </div>
    </div>
  );
}
