/**
 * Simulated Uber ride screen (UberRides) with two stages:
 * - Ride stage (when highlightTarget !== "confirm_btn"): ride list with "Auto"
 *   (id "ride_auto"), "Bike Saver", and "Go Priority", plus a bottom "Choose ..."
 *   button that opens the pickup stage locally (never used as a screenshot target).
 * - Pickup stage (when highlightTarget === "confirm_btn" or after tapping Choose):
 *   heading "Confirm pickup spot", "Drag map to move pin", and bottom
 *   "Confirm pickup" button (id "confirm_btn").
 */
"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Car, Check, MapPin } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface UberRidesProps {
  highlightTarget: string | null;
  onConfirmRide: () => void;
  onBack: () => void;
}

type RideId = "auto" | "bike" | "go";

const RIDE_OPTIONS: Array<{
  id: RideId;
  name: string;
  note: string;
  fare: string;
}> = [
  { id: "auto", name: "Auto", note: "3 mins away • Economy", fare: "₹110" },
  { id: "bike", name: "Bike Saver", note: "4 mins away • Economy", fare: "₹65" },
  { id: "go", name: "Go Priority", note: "5 mins away • Economy", fare: "₹185" },
];

export function UberRides({
  highlightTarget,
  onConfirmRide,
  onBack,
}: UberRidesProps) {
  const [stage, setStage] = useState<"rides" | "pickup">(
    highlightTarget === "confirm_btn" ? "pickup" : "rides"
  );
  const [selectedRide, setSelectedRide] = useState<RideId>("auto");

  useEffect(() => {
    setStage(highlightTarget === "confirm_btn" ? "pickup" : "rides");
  }, [highlightTarget]);

  const activeOption =
    RIDE_OPTIONS.find((r) => r.id === selectedRide) ?? RIDE_OPTIONS[0];

  if (stage === "pickup") {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() =>
              highlightTarget === "confirm_btn" ? onBack() : setStage("rides")
            }
            aria-label="Back to rides"
            className="inline-flex min-h-[56px] items-center gap-1 rounded-control border border-line bg-surface px-4 py-2 text-[18px] font-bold text-ink"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>Back</span>
          </button>
          <h3 className="text-[22px] font-bold text-ink">
            Confirm pickup spot
          </h3>
        </div>

        <p className="text-[18px] font-medium text-muted">
          Drag map to move pin
        </p>

        <div className="flex h-36 flex-col items-center justify-center rounded-card border-2 border-dashed border-primary bg-surface text-center">
          <MapPin className="h-8 w-8 text-primary" aria-hidden="true" />
          <p className="mt-1 text-[18px] font-semibold text-muted">
            Pickup spot preview (simulated)
          </p>
        </div>

        <HighlightWrap active={highlightTarget === "confirm_btn"}>
          <button
            id="confirm_btn"
            type="button"
            onClick={onConfirmRide}
            aria-label="Confirm pickup"
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[18px] font-bold text-white shadow-soft hover:bg-primary-hover"
          >
            <Check className="h-6 w-6" aria-hidden="true" />
            <span>Confirm pickup</span>
          </button>
        </HighlightWrap>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to destination search"
          className="inline-flex min-h-[56px] items-center gap-1 rounded-control border border-line bg-surface px-4 py-2 text-[18px] font-bold text-ink"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back</span>
        </button>
        <h3 className="text-[22px] font-bold text-ink">
          Choose a ride
        </h3>
      </div>

      <div className="space-y-3">
        {RIDE_OPTIONS.map((ride) => {
          const isSelected = selectedRide === ride.id;
          const button = (
            <button
              id={ride.id === "auto" ? "ride_auto" : undefined}
              type="button"
              onClick={() => setSelectedRide(ride.id)}
              aria-pressed={isSelected}
              className={`flex min-h-[64px] w-full items-center justify-between rounded-card border-2 px-4 py-3 text-left ${
                isSelected
                  ? "border-primary bg-primary-soft shadow-soft"
                  : "border-line bg-surface"
              }`}
            >
              <span className="flex items-center gap-3">
                <Car
                  className={`h-6 w-6 ${
                    ride.id === "auto" ? "text-primary" : "text-ink"
                  }`}
                  aria-hidden="true"
                />
                <span>
                  <span className="block text-[18px] font-bold text-ink">
                    {ride.name}
                  </span>
                  <span className="block text-[18px] text-muted">
                    {ride.note}
                  </span>
                </span>
              </span>
              <span className="text-[18px] font-bold text-ink">
                {ride.fare}
              </span>
            </button>
          );

          if (ride.id === "auto") {
            return (
              <HighlightWrap
                key={ride.id}
                active={highlightTarget === "ride_auto"}
              >
                {button}
              </HighlightWrap>
            );
          }
          return <div key={ride.id}>{button}</div>;
        })}
      </div>

      <button
        type="button"
        onClick={() => setStage("pickup")}
        className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[18px] font-bold text-white shadow-soft hover:bg-primary-hover"
      >
        <Check className="h-6 w-6" aria-hidden="true" />
        <span>Choose {activeOption.name}</span>
      </button>
    </div>
  );
}
