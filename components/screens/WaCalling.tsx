/**
 * Simulated WhatsApp video calling screen (WaCalling).
 * Shows "Calling Amma..." / "Ringing..." with End Call and Mute buttons.
 */
"use client";

import { MicOff, PhoneOff, User } from "lucide-react";

interface WaCallingProps {
  onEndCall: () => void;
}

export function WaCalling({ onEndCall }: WaCallingProps) {
  return (
    <div className="flex min-h-[440px] flex-col items-center justify-between rounded-3xl bg-[#1A1F36] p-6 text-center text-white">
      <div className="space-y-3 pt-4">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-teal text-[#062B27]">
          <User className="h-11 w-11" aria-hidden="true" />
        </div>
        <h3 className="text-[24px] font-extrabold">Calling Amma...</h3>
        <p className="text-[18px] text-white/85">Ringing (simulated call)</p>
      </div>

      <div className="grid w-full grid-cols-2 gap-3">
        <button
          type="button"
          aria-label="Mute call"
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-white/40 bg-white/10 px-4 py-3 text-[18px] font-bold text-white"
        >
          <MicOff className="h-5 w-5" aria-hidden="true" />
          <span>Mute</span>
        </button>

        <button
          type="button"
          onClick={onEndCall}
          aria-label="End call"
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-saffron px-4 py-3 text-[18px] font-extrabold text-[#1A1F36]"
        >
          <PhoneOff className="h-5 w-5" aria-hidden="true" />
          <span>End</span>
        </button>
      </div>
    </div>
  );
}
