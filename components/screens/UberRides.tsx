/**
 * Simulated Uber ride selection screen (UberRides).
 * Displays "Choose a ride" with "Uber Auto" (id "ride_auto"), "Uber Go",
 * and bottom "Confirm" button (id "confirm_btn").
 */
"use client";

import { useState } from "react";
import { ArrowLeft, Car, Check } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface UberRidesProps {
  highlightTarget: string | null;
  onConfirmRide: () => void;
  onBack: () => void;
}

export function UberRides({
  highlightTarget,
  onConfirmRide,
  onBack,
}: UberRidesProps) {
  const [selectedRide, setSelectedRide] = useState<"auto" | "go">("auto");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to destination search"
          className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl border border-[#1A1F36]/25 bg-white px-4 py-2 text-[18px] font-bold text-[#1A1F36]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back</span>
        </button>
        <h3 className="text-[22px] font-extrabold text-[#1A1F36]">
          Choose a ride
        </h3>
      </div>

      <div className="space-y-3">
        <HighlightWrap active={highlightTarget === "ride_auto"}>
          <button
            id="ride_auto"
            type="button"
            onClick={() => setSelectedRide("auto")}
            aria-pressed={selectedRide === "auto"}
            className={`flex min-h-[64px] w-full items-center justify-between rounded-2xl border-2 px-4 py-3 text-left ${
              selectedRide === "auto"
                ? "border-indigo bg-white shadow-sm"
                : "border-[#1A1F36]/20 bg-white"
            }`}
          >
            <span className="flex items-center gap-3">
              <Car className="h-6 w-6 text-indigo" aria-hidden="true" />
              <span>
                <span className="block text-[18px] font-extrabold text-[#1A1F36]">
                  Uber Auto
                </span>
                <span className="block text-[18px] text-[#1A1F36]/75">
                  3 mins away • Cash
                </span>
              </span>
            </span>
            <span className="text-[18px] font-extrabold text-[#1A1F36]">
              Rs 110
            </span>
          </button>
        </HighlightWrap>

        <button
          type="button"
          onClick={() => setSelectedRide("go")}
          aria-pressed={selectedRide === "go"}
          className={`flex min-h-[64px] w-full items-center justify-between rounded-2xl border-2 px-4 py-3 text-left ${
            selectedRide === "go"
              ? "border-indigo bg-white shadow-sm"
              : "border-[#1A1F36]/20 bg-white"
          }`}
        >
          <span className="flex items-center gap-3">
            <Car className="h-6 w-6 text-[#1A1F36]" aria-hidden="true" />
            <span>
              <span className="block text-[18px] font-extrabold text-[#1A1F36]">
                Uber Go
              </span>
              <span className="block text-[18px] text-[#1A1F36]/75">
                5 mins away • Cash
              </span>
            </span>
          </span>
          <span className="text-[18px] font-extrabold text-[#1A1F36]">
            Rs 185
          </span>
        </button>
      </div>

      <HighlightWrap active={highlightTarget === "confirm_btn"}>
        <button
          id="confirm_btn"
          type="button"
          onClick={onConfirmRide}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1A1F36] px-5 py-3 text-[18px] font-extrabold text-white shadow"
        >
          <Check className="h-6 w-6" aria-hidden="true" />
          <span>Confirm</span>
        </button>
      </HighlightWrap>
    </div>
  );
}
