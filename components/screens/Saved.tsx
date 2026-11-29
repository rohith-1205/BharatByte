/**
 * Simulated Saved confirmation screen inside the practice phone.
 * Displays a green confirmation ("Address saved") and a button to return to home.
 */
"use client";

import { CheckCircle2, Home } from "lucide-react";

interface SavedProps {
  onBackHome: () => void;
}

export function Saved({ onBackHome }: SavedProps) {
  return (
    <div className="flex min-h-[420px] flex-col items-center justify-center space-y-5 text-center">
      <div className="w-full rounded-3xl border-2 border-[#15803D] bg-[#ECFDF5] p-6 text-[#14532D] shadow-sm">
        <CheckCircle2
          className="mx-auto h-14 w-14 text-[#15803D]"
          aria-hidden="true"
        />
        <h3 className="mt-3 text-[24px] font-extrabold">Address saved</h3>
        <p className="mt-2 text-[18px] font-medium">
          Your delivery address is updated on this simulated screen.
        </p>
      </div>

      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-indigo bg-white px-5 py-3 text-[18px] font-bold text-indigo"
      >
        <Home className="h-5 w-5" aria-hidden="true" />
        <span>Back to Home</span>
      </button>
    </div>
  );
}
