/**
 * Simulated SwiggyHome screen inside the practice phone.
 * Shows the clickable top location header ("Home - Anna Nagar"), search bar,
 * food category chips, and two fictional restaurant cards.
 */
"use client";

import { ChevronDown, MapPin, Search, Utensils } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface SwiggyHomeProps {
  highlightTarget: string | null;
  onSelectLocation: () => void;
}

const CATEGORIES = ["Idli & Dosa", "South Indian", "Tiffin", "Coffee"];

const RESTAURANTS = [
  { name: "Madras Tiffin House", details: "South Indian • 25 mins" },
  { name: "Kaveri Meals Kitchen", details: "Home Style Meals • 30 mins" },
];

export function SwiggyHome({
  highlightTarget,
  onSelectLocation,
}: SwiggyHomeProps) {
  return (
    <div className="space-y-4">
      <HighlightWrap active={highlightTarget === "location_header"}>
        <button
          id="location_header"
          type="button"
          onClick={onSelectLocation}
          className="flex min-h-[56px] w-full items-center justify-between rounded-2xl border-2 border-saffron bg-white px-4 py-3 text-left transition hover:bg-cream"
        >
          <span className="flex items-center gap-3">
            <MapPin
              className="h-6 w-6 shrink-0 text-[#C25E00]"
              aria-hidden="true"
            />
            <span>
              <span className="flex items-center gap-1 text-[18px] font-extrabold text-[#1A1F36]">
                Home - Anna Nagar
                <ChevronDown className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="block text-[18px] text-[#1A1F36]/75">
                Delivering to current address
              </span>
            </span>
          </span>
        </button>
      </HighlightWrap>

      <div className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-[#1A1F36]/20 bg-white px-4 py-2">
        <Search className="h-5 w-5 shrink-0 text-[#1A1F36]/70" aria-hidden="true" />
        <span className="text-[18px] text-[#1A1F36]/70">
          Search for dishes or restaurants
        </span>
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Food categories">
        {CATEGORIES.map((category) => (
          <span
            key={category}
            className="inline-flex items-center rounded-full border border-saffron/60 bg-white px-3 py-1.5 text-[18px] font-semibold text-[#1A1F36]"
          >
            {category}
          </span>
        ))}
      </div>

      <div className="space-y-3">
        <p className="text-[18px] font-extrabold text-[#1A1F36]">
          Restaurants near you
        </p>
        {RESTAURANTS.map((place) => (
          <div
            key={place.name}
            className="flex items-center gap-3 rounded-2xl border border-[#1A1F36]/15 bg-white p-4 shadow-sm"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-saffron/25 text-[#1A1F36]">
              <Utensils className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[18px] font-extrabold text-[#1A1F36]">
                {place.name}
              </p>
              <p className="text-[18px] text-[#1A1F36]/80">{place.details}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
