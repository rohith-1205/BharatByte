/**
 * Simulated smartphone container (~390x780) with rounded corners, realistic status bar
 * (time, network, wifi, battery), active task context pill, and overlay slot.
 */
"use client";

import { useRef, type ReactNode, type RefObject } from "react";
import { BatteryFull, Signal, Wifi } from "lucide-react";
import { motion } from "framer-motion";
import { AddressForm } from "@/components/screens/AddressForm";
import { AddressList } from "@/components/screens/AddressList";
import { PhoneHome } from "@/components/screens/PhoneHome";
import { Saved } from "@/components/screens/Saved";
import { SwiggyHome } from "@/components/screens/SwiggyHome";
import { UberBooked } from "@/components/screens/UberBooked";
import { UberHome } from "@/components/screens/UberHome";
import { UberRides } from "@/components/screens/UberRides";
import { UberSearch } from "@/components/screens/UberSearch";
import { WaCalling } from "@/components/screens/WaCalling";
import { WaChat } from "@/components/screens/WaChat";
import { WaChats } from "@/components/screens/WaChats";
import { WaPermission } from "@/components/screens/WaPermission";
import type { ScreenName } from "@/lib/types";

interface PhoneFrameProps {
  screen: ScreenName;
  highlightTarget: string | null;
  contextLabel?: string;
  subtitleLabel?: string;
  appName?: string;
  familyBadge?: string | null;
  hasBottomOverlay?: boolean;
  onScreenChange?: (nextScreen: ScreenName) => void;
  overlay?: (containerRef: RefObject<HTMLDivElement | null>) => ReactNode;
}

export function PhoneFrame({
  screen,
  highlightTarget,
  contextLabel = "Ready to help",
  subtitleLabel = "Practice screen, no real account",
  appName = "your app",
  familyBadge = null,
  hasBottomOverlay = false,
  onScreenChange,
  overlay,
}: PhoneFrameProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);

  function navigate(next: ScreenName) {
    onScreenChange?.(next);
  }

  return (
    <div className="flex w-full flex-col items-center">
      <div className="mb-3 flex flex-col items-center gap-1.5 text-center">
        <div
          role="status"
          aria-label="Active guide context"
          className="inline-flex min-h-[38px] items-center rounded-full border-2 border-indigo/25 bg-white px-4 py-1 text-[16px] font-extrabold text-indigo shadow-sm"
        >
          {contextLabel}
        </div>
        <p className="text-[16px] font-semibold text-[#1A1F36]/75">
          {subtitleLabel}
        </p>
      </div>

      <div
        aria-label="Simulated phone screen"
        className="relative flex min-h-[680px] w-full flex-col overflow-hidden rounded-[40px] border-[6px] border-[#1A1F36] bg-white shadow-2xl sm:min-h-[780px] sm:max-w-[390px] sm:rounded-[44px]"
      >
        {/* Realistic Android-style phone status bar + camera cutout */}
        <div className="flex flex-col items-center bg-[#1A1F36] pb-2.5 pt-2 text-white">
          <div className="flex w-full items-center justify-between px-6 text-[16px] font-bold">
            <span>9:41</span>
            <span
              aria-hidden="true"
              className="h-4 w-24 rounded-full bg-black/80 ring-1 ring-white/15"
            />
            <span
              aria-hidden="true"
              className="flex items-center gap-1.5 text-white"
            >
              <Signal className="h-4 w-4" />
              <Wifi className="h-4 w-4" />
              <BatteryFull className="h-5 w-5" />
            </span>
          </div>
        </div>

        {/* Simulated app viewport (scrollable above bottom sheet) + fixed overlay slot */}
        <div
          ref={viewportRef}
          className="relative flex-1 overflow-hidden bg-cream"
        >
          <div
            data-phone-scroll="true"
            className={`h-full overflow-y-auto p-4 ${
              hasBottomOverlay ? "pb-[320px]" : "pb-20"
            }`}
          >
            <motion.div
              key={screen}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.18 }}
              className="min-h-full"
            >
            {screen === "phone_home" && (
              <PhoneHome onOpenApp={(next) => navigate(next)} />
            )}

            {screen === "real_app" && (
              <div className="flex min-h-[340px] flex-col items-center justify-center gap-3 rounded-3xl border-2 border-indigo/20 bg-white p-6 text-center shadow-sm">
                {familyBadge && (
                  <span className="inline-flex items-center rounded-full bg-teal/20 px-3.5 py-1 text-[15px] font-extrabold text-[#065E53]">
                    {familyBadge}
                  </span>
                )}
                <p className="break-words text-[22px] font-extrabold leading-snug text-indigo">
                  Open {appName || "your app"} on your phone and follow along.
                </p>
              </div>
            )}

            {screen === "swiggy_home" && (
              <SwiggyHome
                highlightTarget={highlightTarget}
                onSelectLocation={() => navigate("address_list")}
              />
            )}

            {screen === "address_list" && (
              <AddressList
                highlightTarget={highlightTarget}
                onAddAddress={() => navigate("address_form")}
                onBack={() => navigate("swiggy_home")}
              />
            )}

            {screen === "address_form" && (
              <AddressForm
                highlightTarget={highlightTarget}
                onSaveAddress={() => navigate("saved")}
                onBack={() => navigate("address_list")}
              />
            )}

            {screen === "saved" && (
              <Saved onBackHome={() => navigate("swiggy_home")} />
            )}

            {screen === "wa_chats" && (
              <WaChats
                highlightTarget={highlightTarget}
                onOpenAmmaChat={() => navigate("wa_chat")}
                onBackHome={() => navigate("phone_home")}
              />
            )}

            {screen === "wa_chat" && (
              <WaChat
                highlightTarget={highlightTarget}
                onStartVideoCall={() => navigate("wa_permission")}
                onBack={() => navigate("wa_chats")}
              />
            )}

            {screen === "wa_permission" && (
              <WaPermission
                highlightTarget={highlightTarget}
                onAllow={() => navigate("wa_calling")}
                onDeny={() => navigate("wa_chat")}
              />
            )}

            {screen === "wa_calling" && (
              <WaCalling onEndCall={() => navigate("wa_chat")} />
            )}

            {screen === "uber_home" && (
              <UberHome
                highlightTarget={highlightTarget}
                onTapWhereTo={() => navigate("uber_search")}
                onBackHome={() => navigate("phone_home")}
              />
            )}

            {screen === "uber_search" && (
              <UberSearch
                highlightTarget={highlightTarget}
                onSelectDestination={() => navigate("uber_rides")}
                onBack={() => navigate("uber_home")}
              />
            )}

            {screen === "uber_rides" && (
              <UberRides
                highlightTarget={highlightTarget}
                onConfirmRide={() => navigate("uber_booked")}
                onBack={() => navigate("uber_search")}
              />
            )}

            {screen === "uber_booked" && (
              <UberBooked onBackHome={() => navigate("uber_home")} />
            )}
            </motion.div>
          </div>

          {overlay?.(viewportRef)}
        </div>
      </div>
    </div>
  );
}
