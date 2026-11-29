/**
 * Simulated smartphone container (~390x780) with rounded corners, notch, and soft shadow.
 * Renders PhoneHome plus simulated Swiggy, WhatsApp, and Uber screens, lifts screen
 * transitions via onScreenChange, and exposes an overlay slot for HelperBubble and BottomSheet.
 */
"use client";

import { useRef, type ReactNode, type RefObject } from "react";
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
  onScreenChange?: (nextScreen: ScreenName) => void;
  overlay?: (containerRef: RefObject<HTMLDivElement | null>) => ReactNode;
}

export function PhoneFrame({
  screen,
  highlightTarget,
  onScreenChange,
  overlay,
}: PhoneFrameProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);

  function navigate(next: ScreenName) {
    onScreenChange?.(next);
  }

  return (
    <div className="flex w-full flex-col items-center">
      <p className="mb-3 text-[18px] font-bold text-indigo">
        Simulated app for demonstration
      </p>

      <div
        aria-label="Simulated phone screen"
        className="relative flex min-h-[680px] w-full flex-col overflow-hidden rounded-[40px] border-[6px] border-[#1A1F36] bg-white shadow-2xl sm:min-h-[780px] sm:max-w-[390px] sm:rounded-[44px]"
      >
        {/* Phone top notch & status header */}
        <div className="flex flex-col items-center bg-[#1A1F36] pb-3 pt-2 text-white">
          <div
            aria-hidden="true"
            className="mb-2 h-5 w-32 rounded-full bg-black/70"
          />
          <div className="flex w-full items-center justify-between px-6 text-[18px] font-semibold">
            <span>Demo Phone</span>
            <span>9:41</span>
          </div>
        </div>

        {/* Simulated app viewport + helper bubble/bottom sheet overlay */}
        <div
          ref={viewportRef}
          className="relative flex-1 overflow-hidden bg-cream p-4"
        >
          <motion.div
            key={screen}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.18 }}
          >
            {screen === "phone_home" && (
              <PhoneHome onOpenApp={(next) => navigate(next)} />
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

          {overlay?.(viewportRef)}
        </div>

        {/* Bottom home indicator bar */}
        <div className="flex justify-center bg-cream py-3">
          <div
            aria-hidden="true"
            className="h-1.5 w-28 rounded-full bg-[#1A1F36]/30"
          />
        </div>
      </div>
    </div>
  );
}
