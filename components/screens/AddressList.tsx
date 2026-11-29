/**
 * Simulated AddressList screen inside the practice phone.
 * Displays "Select a location", a search bar, saved addresses "Home" and "Work",
 * and the clickable "Add address" button (id "add_address_btn").
 */
"use client";

import { ArrowLeft, Briefcase, Home, Plus, Search } from "lucide-react";
import { HighlightWrap } from "@/components/screens/HighlightWrap";

interface AddressListProps {
  highlightTarget: string | null;
  onAddAddress: () => void;
  onBack: () => void;
}

const SAVED_ADDRESSES = [
  {
    label: "Home",
    detail: "14, 2nd Avenue, Anna Nagar",
    kind: "home" as const,
  },
  {
    label: "Work",
    detail: "28, Greams Road, Thousand Lights",
    kind: "work" as const,
  },
];

export function AddressList({
  highlightTarget,
  onAddAddress,
  onBack,
}: AddressListProps) {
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
          Select a location
        </h3>
      </div>

      <div className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-[#1A1F36]/20 bg-white px-4 py-2">
        <Search className="h-5 w-5 shrink-0 text-[#1A1F36]/70" aria-hidden="true" />
        <span className="text-[18px] text-[#1A1F36]/70">
          Search area or street
        </span>
      </div>

      <div className="space-y-3">
        <p className="text-[18px] font-bold text-[#1A1F36]/80">
          Saved addresses
        </p>
        {SAVED_ADDRESSES.map((addr) => (
          <div
            key={addr.label}
            className="flex items-start gap-3 rounded-2xl border border-[#1A1F36]/15 bg-white p-4"
          >
            {addr.kind === "home" ? (
              <Home
                className="mt-1 h-6 w-6 shrink-0 text-indigo"
                aria-hidden="true"
              />
            ) : (
              <Briefcase
                className="mt-1 h-6 w-6 shrink-0 text-indigo"
                aria-hidden="true"
              />
            )}
            <div>
              <p className="text-[18px] font-extrabold text-[#1A1F36]">
                {addr.label}
              </p>
              <p className="text-[18px] text-[#1A1F36]/80">{addr.detail}</p>
            </div>
          </div>
        ))}
      </div>

      <HighlightWrap active={highlightTarget === "add_address_btn"}>
        <button
          id="add_address_btn"
          type="button"
          onClick={onAddAddress}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-saffron px-5 py-3 text-[18px] font-extrabold text-[#1A1F36] shadow-sm transition hover:brightness-95"
        >
          <Plus className="h-6 w-6" aria-hidden="true" />
          <span>Add address</span>
        </button>
      </HighlightWrap>
    </div>
  );
}
