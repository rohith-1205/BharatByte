/**
 * Simulated AddressForm screen inside the practice phone.
 * Shows a simple map placeholder, "House / Flat no." (id "house_input"),
 * "Area / Landmark", and a bottom "Save address" button (id "save_address_btn").
 */
"use client";

import { useState } from "react";
import { ArrowLeft, Check, MapPin } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface AddressFormProps {
  highlightTarget: string | null;
  onSaveAddress: () => void;
  onBack: () => void;
}

export function AddressForm({
  highlightTarget,
  onSaveAddress,
  onBack,
}: AddressFormProps) {
  const [houseNo, setHouseNo] = useState("");
  const [area, setArea] = useState("");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border border-[#1A1F36]/25 bg-white px-4 py-2 text-[18px] font-bold text-[#1A1F36]"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>Back</span>
        </button>
        <h3 className="text-[22px] font-extrabold text-[#1A1F36]">
          Add new address
        </h3>
      </div>

      {/* Simple simulated map placeholder */}
      <div className="flex h-28 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-saffron bg-white text-center">
        <MapPin className="h-8 w-8 text-[#C25E00]" aria-hidden="true" />
        <p className="mt-1 text-[18px] font-semibold text-[#1A1F36]/80">
          Map pin preview (simulated)
        </p>
      </div>

      <div>
        <label
          htmlFor="house_input"
          className="mb-1 block text-[18px] font-bold text-[#1A1F36]"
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
            className="min-h-[56px] w-full rounded-2xl border-2 border-[#1A1F36]/25 bg-white px-4 text-[18px] text-[#1A1F36]"
          />
        </HighlightWrap>
      </div>

      <div>
        <label
          htmlFor="area_input"
          className="mb-1 block text-[18px] font-bold text-[#1A1F36]"
        >
          Area / Landmark
        </label>
        <input
          id="area_input"
          type="text"
          value={area}
          onChange={(e) => setArea(e.target.value)}
          placeholder="e.g. Gandhi Road, Adyar"
          className="min-h-[56px] w-full rounded-2xl border-2 border-[#1A1F36]/25 bg-white px-4 text-[18px] text-[#1A1F36]"
        />
      </div>

      <HighlightWrap active={highlightTarget === "save_address_btn"}>
        <button
          id="save_address_btn"
          type="button"
          onClick={onSaveAddress}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-saffron px-5 py-3 text-[18px] font-extrabold text-[#1A1F36] shadow-sm transition hover:brightness-95"
        >
          <Check className="h-6 w-6" aria-hidden="true" />
          <span>Save address</span>
        </button>
      </HighlightWrap>
    </div>
  );
}
