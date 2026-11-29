/**
 * Simulated Android-style PhoneHome screen inside the practice phone.
 * Renders a soft wallpaper gradient, 4-per-row rounded-square app grid with tappable
 * Swiggy, WhatsApp, and Uber icons alongside muted decorative apps, plus a bottom dock.
 */
"use client";

import {
  Camera,
  Car,
  Image as ImageIcon,
  Landmark,
  MessageCircle,
  Phone,
  PlaySquare,
  Settings,
  UtensilsCrossed,
} from "lucide-react";
import type { ScreenName } from "@/lib/types";

interface PhoneHomeProps {
  onOpenApp: (screen: ScreenName) => void;
}

interface AppTile {
  name: string;
  screen?: ScreenName;
  badgeBg: string;
  badgeText: string;
  Icon: typeof UtensilsCrossed;
}

const GRID_APPS: AppTile[] = [
  {
    name: "Swiggy",
    screen: "swiggy_home",
    badgeBg: "bg-saffron",
    badgeText: "text-[#1A1F36]",
    Icon: UtensilsCrossed,
  },
  {
    name: "WhatsApp",
    screen: "wa_chats",
    badgeBg: "bg-teal",
    badgeText: "text-[#062B27]",
    Icon: MessageCircle,
  },
  {
    name: "Uber",
    screen: "uber_home",
    badgeBg: "bg-[#1A1F36]",
    badgeText: "text-white",
    Icon: Car,
  },
  {
    name: "Bank",
    badgeBg: "bg-slate-200",
    badgeText: "text-slate-600",
    Icon: Landmark,
  },
  {
    name: "Videos",
    badgeBg: "bg-slate-200",
    badgeText: "text-slate-600",
    Icon: PlaySquare,
  },
];

const DOCK_APPS: AppTile[] = [
  {
    name: "Phone",
    badgeBg: "bg-slate-200",
    badgeText: "text-slate-600",
    Icon: Phone,
  },
  {
    name: "Camera",
    badgeBg: "bg-slate-200",
    badgeText: "text-slate-600",
    Icon: Camera,
  },
  {
    name: "Gallery",
    badgeBg: "bg-slate-200",
    badgeText: "text-slate-600",
    Icon: ImageIcon,
  },
  {
    name: "Settings",
    badgeBg: "bg-slate-200",
    badgeText: "text-slate-600",
    Icon: Settings,
  },
];

export function PhoneHome({ onOpenApp }: PhoneHomeProps) {
  return (
    <div className="flex h-full min-h-[590px] flex-col justify-between rounded-3xl bg-gradient-to-b from-[#EEF2FF] via-[#FFF8EE] to-[#FFE8CC] p-4 sm:min-h-[670px]">
      <div className="space-y-6">
        {/* Clean clock / weather header like an Android home screen */}
        <div className="pt-2 text-center">
          <p className="text-[36px] font-extrabold leading-none text-indigo">
            9:41
          </p>
          <p className="mt-1 text-[16px] font-semibold text-[#1A1F36]/75">
            Tap an app or the orange bubble
          </p>
        </div>

        {/* 4-per-row rounded-square app icon grid */}
        <div className="grid grid-cols-4 gap-x-2 gap-y-5">
          {GRID_APPS.map(({ name, screen, badgeBg, badgeText, Icon }) =>
            screen ? (
              <button
                key={name}
                type="button"
                onClick={() => onOpenApp(screen)}
                aria-label={`Open ${name}`}
                className="flex min-h-[72px] flex-col items-center gap-1.5 rounded-xl p-1 text-center transition hover:scale-105"
              >
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-2xl shadow-md ring-2 ring-white ${badgeBg} ${badgeText}`}
                >
                  <Icon className="h-7 w-7" aria-hidden="true" />
                </span>
                <span className="text-[14px] font-extrabold text-[#1A1F36]">
                  {name}
                </span>
              </button>
            ) : (
              <div
                key={name}
                aria-hidden="true"
                className="flex flex-col items-center gap-1.5 p-1 text-center opacity-70"
              >
                <span
                  className={`flex h-14 w-14 items-center justify-center rounded-2xl shadow-sm ${badgeBg} ${badgeText}`}
                >
                  <Icon className="h-7 w-7" />
                </span>
                <span className="text-[14px] font-semibold text-slate-700">
                  {name}
                </span>
              </div>
            )
          )}
        </div>
      </div>

      {/* Frosted bottom Android dock above floating bubble */}
      <div
        aria-hidden="true"
        className="mb-14 grid grid-cols-4 gap-2 rounded-3xl bg-white/75 p-2.5 shadow-sm backdrop-blur"
      >
        {DOCK_APPS.map(({ name, badgeBg, badgeText, Icon }) => (
          <div
            key={name}
            className="flex flex-col items-center gap-1 text-center opacity-75"
          >
            <span
              className={`flex h-12 w-12 items-center justify-center rounded-2xl ${badgeBg} ${badgeText}`}
            >
              <Icon className="h-6 w-6" />
            </span>
            <span className="text-[12px] font-semibold text-slate-700">
              {name}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
