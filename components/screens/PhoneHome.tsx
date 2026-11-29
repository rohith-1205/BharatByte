/**
 * Simulated PhoneHome screen inside the practice phone.
 * Displays three large app icons (Swiggy, WhatsApp, Uber) using original simple styling.
 */
"use client";

import { Car, MessageCircle, UtensilsCrossed } from "lucide-react";
import type { ScreenName } from "@/lib/types";

interface PhoneHomeProps {
  onOpenApp: (screen: ScreenName) => void;
}

const APPS: Array<{
  name: string;
  subtitle: string;
  screen: ScreenName;
  badgeBg: string;
  badgeText: string;
  Icon: typeof UtensilsCrossed;
}> = [
  {
    name: "Swiggy",
    subtitle: "Food delivery",
    screen: "swiggy_home",
    badgeBg: "bg-saffron",
    badgeText: "text-[#1A1F36]",
    Icon: UtensilsCrossed,
  },
  {
    name: "WhatsApp",
    subtitle: "Chats & video",
    screen: "wa_chats",
    badgeBg: "bg-teal",
    badgeText: "text-[#062B27]",
    Icon: MessageCircle,
  },
  {
    name: "Uber",
    subtitle: "Auto & cabs",
    screen: "uber_home",
    badgeBg: "bg-[#1A1F36]",
    badgeText: "text-white",
    Icon: Car,
  },
];

export function PhoneHome({ onOpenApp }: PhoneHomeProps) {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white p-4 text-center shadow-sm">
        <p className="text-[20px] font-extrabold text-indigo">Phone Home</p>
        <p className="text-[18px] text-[#1A1F36]/80">
          Tap an app or use the voice bubble
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {APPS.map(({ name, subtitle, screen, badgeBg, badgeText, Icon }) => (
          <button
            key={name}
            type="button"
            onClick={() => onOpenApp(screen)}
            aria-label={`Open ${name}`}
            className="flex min-h-[72px] w-full items-center gap-4 rounded-2xl border-2 border-indigo/20 bg-white px-4 py-3 text-left shadow-sm transition hover:border-indigo"
          >
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${badgeBg} ${badgeText}`}
            >
              <Icon className="h-7 w-7" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[20px] font-extrabold text-[#1A1F36]">
                {name}
              </span>
              <span className="block text-[18px] text-[#1A1F36]/75">
                {subtitle}
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
