/**
 * Simulated AddressForm screen inside the practice phone with two stages:
 * - Map stage (when highlightTarget === "confirm_location_btn"): search bar,
 *   map pin preview, and green "Confirm & proceed" button (id "confirm_location_btn").
 * - Form stage (otherwise, or after tapping "Confirm & proceed"): House / Office /
 *   Other selector, "House / Flat no." (id "house_input"), "Area / Landmark",
 *   and bottom "Save address" button (id "save_address_btn").
 */
"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Check, MapPin, Search } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface AddressFormProps {
  highlightTarget: string | null;
  onSaveAddress: () => void;
  onBack: () => void;
}

const TAG_OPTIONS = ["House", "Office", "Other"] as const;

export function AddressForm({
  highlightTarget,
  onSaveAddress,
  onBack,
}: AddressFormProps) {
  const [stage, setStage] = useState<"map" | "form">(
    highlightTarget === "confirm_location_btn" ? "map" : "form"
  );
  const [addressTag, setAddressTag] =
    useState<(typeof TAG_OPTIONS)[number]>("House");
  const [houseNo, setHouseNo] = useState("");
  const [area, setArea] = useState("");

  useEffect(() => {
    setStage(highlightTarget === "confirm_location_btn" ? "map" : "form");
  }, [highlightTarget]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to saved addresses"
          className="inline-flex min-h-[56px] items-center gap-2 rounded-control border border-line bg-surface px-4 py-2 text-[18px] font-bold text-ink"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back</span>
        </button>
        <h3 className="text-[22px] font-bold text-ink">
          Add new address
        </h3>
      </div>

      {stage === "map" ? (
        <div className="space-y-4">
          <div className="flex min-h-[56px] items-center gap-3 rounded-control border border-line bg-surface px-4 py-2">
            <Search className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
            <span className="text-[18px] text-muted">
              Search an area or address
            </span>
          </div>

          {/* Simple simulated map placeholder */}
          <div className="flex h-36 flex-col items-center justify-center rounded-card border-2 border-dashed border-accent bg-surface text-center">
            <MapPin className="h-8 w-8 text-accent-ink" aria-hidden="true" />
            <p className="mt-1 text-[18px] font-semibold text-muted">
              Map pin preview (simulated)
            </p>
          </div>

          <HighlightWrap active={highlightTarget === "confirm_location_btn"}>
            <button
              id="confirm_location_btn"
              type="button"
              onClick={() => setStage("form")}
              aria-label="Confirm & proceed"
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-control bg-success-strong px-5 py-3 text-[18px] font-bold text-white shadow-soft"
            >
              <Check className="h-6 w-6" aria-hidden="true" />
              <span>Confirm &amp; proceed</span>
            </button>
          </HighlightWrap>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2" role="group" aria-label="Save address as">
            {TAG_OPTIONS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setAddressTag(tag)}
                aria-pressed={addressTag === tag}
                className={`min-h-[56px] flex-1 rounded-control border px-3 py-2 text-[18px] font-bold ${
                  addressTag === tag
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-line bg-surface text-ink"
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          <div>
            <label
              htmlFor="house_input"
              className="mb-1 block text-[18px] font-bold text-ink"
            >
              House / Flat no.
            </label>
            <HighlightWrap active={highlightTarget === "house_input"}>
              <input
                id="house_input"
                type="text"
                value={houseNo}
                onChange={(e) => setHouseNo(e.target.value)}
                placeholder="e.g. Flat 3B, Lotus Apartments"
                className="min-h-[56px] w-full rounded-control border-2 border-line bg-surface px-4 text-[18px] text-ink"
              />
            </HighlightWrap>
          </div>

          <div>
            <label
              htmlFor="area_input"
              className="mb-1 block text-[18px] font-bold text-ink"
            >
              Area / Landmark
            </label>
            <input
              id="area_input"
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="e.g. Gandhi Road, Adyar"
              className="min-h-[56px] w-full rounded-control border-2 border-line bg-surface px-4 text-[18px] text-ink"
            />
          </div>

          <HighlightWrap active={highlightTarget === "save_address_btn"}>
            <button
              id="save_address_btn"
              type="button"
              onClick={onSaveAddress}
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-control bg-accent px-5 py-3 text-[18px] font-bold text-ink shadow-soft transition-colors"
            >
              <Check className="h-6 w-6" aria-hidden="true" />
              <span>Save address</span>
            </button>
          </HighlightWrap>
        </div>
      )}
    </div>
  );
}
