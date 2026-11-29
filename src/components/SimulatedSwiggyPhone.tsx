/**
 * Simulated Swiggy Smartphone Screen component.
 * Renders safe React mockups of the 5 address-change screens plus 4 recovery screens.
 * Never claims to observe or control real apps; highlights the target control for the active step.
 */
"use client";

import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Home,
  MapPin,
  Navigation,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import type { SimulatedScreenId } from "@/lib/types";

interface SimulatedSwiggyPhoneProps {
  screenId: SimulatedScreenId;
  targetElementId: string;
  activeAddressLabel: string;
  activeAddressDetail: string;
  onTapTopAddressBar: () => void;
  onSelectSavedAddress: (label: string, detail: string) => void;
  onTapAddNewAddress: () => void;
  onConfirmMapPin: (street: string) => void;
  onSaveFinalAddress: (flatAndLandmark: string, label: string) => void;
  onTriggerUnexpectedScreen: (screen: SimulatedScreenId) => void;
  onRecoverFromUnexpected: (fromScreen: SimulatedScreenId) => void;
  onResetFlow: () => void;
}

const STREET_SUGGESTIONS = [
  "22, Gandhi Road, Adyar",
  "18, Lattice Bridge Road, Thiruvanmiyur",
  "45, Pondy Bazaar, T. Nagar",
];

export function SimulatedSwiggyPhone({
  screenId,
  targetElementId,
  activeAddressLabel,
  activeAddressDetail,
  onTapTopAddressBar,
  onSelectSavedAddress,
  onTapAddNewAddress,
  onConfirmMapPin,
  onSaveFinalAddress,
  onTriggerUnexpectedScreen,
  onRecoverFromUnexpected,
  onResetFlow,
}: SimulatedSwiggyPhoneProps) {
  const [streetQuery, setStreetQuery] = useState(STREET_SUGGESTIONS[0]);
  const [flatNo, setFlatNo] = useState("Flat 3B, Lotus Apartments");
  const [saveTag, setSaveTag] = useState("Daughter's House");

  const spotlightRing = (elementId: string) =>
    targetElementId === elementId
      ? "ring-4 ring-[#F28C28] ring-offset-2 ring-offset-white shadow-lg"
      : "";

  return (
    <section
      aria-label="Simulated Swiggy Practice Phone"
      className="flex flex-col items-center gap-4"
    >
      {/* Clear simulation disclosure badge (Hard Rule 5) */}
      <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#2B3A8F]/25 bg-white px-4 py-2 text-[18px] font-bold text-[#2B3A8F] shadow-sm">
        <Smartphone className="h-5 w-5" aria-hidden="true" />
        <span>Practice Phone • Simulated Swiggy (Not real app)</span>
      </div>

      {/* Simulated Phone Shell */}
      <div className="w-full max-w-[400px] overflow-hidden rounded-[36px] border-4 border-[#1A1F36] bg-white shadow-2xl">
        {/* Phone Status Bar */}
        <div className="flex items-center justify-between bg-[#1A1F36] px-6 py-3 text-[18px] font-bold text-white">
          <span>Swiggy Practice</span>
          <span>11:05 AM</span>
        </div>

        {/* Simulated App Screen Body */}
        <div className="min-h-[470px] bg-[#FFF8EE] p-4">
          <AnimatePresence mode="wait">
            {screenId === "home" && (
              <motion.div
                key="home"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="space-y-4"
              >
                <button
                  id="swiggy-top-address-btn"
                  type="button"
                  onClick={onTapTopAddressBar}
                  className={`flex min-h-[56px] w-full items-center justify-between rounded-2xl border-2 border-[#F28C28] bg-white px-4 py-3 text-left ${spotlightRing(
                    "swiggy-top-address-btn"
                  )}`}
                >
                  <span className="flex items-center gap-3">
                    <MapPin
                      className="h-7 w-7 shrink-0 text-[#F28C28]"
                      aria-hidden="true"
                    />
                    <span>
                      <span className="flex items-center gap-1 text-[18px] font-extrabold text-[#1A1F36]">
                        {activeAddressLabel}
                        <ChevronDown className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="block text-[18px] text-[#1A1F36]/80">
                        {activeAddressDetail}
                      </span>
                    </span>
                  </span>
                </button>

                <div className="rounded-2xl border-2 border-[#2B3A8F]/15 bg-white p-4">
                  <p className="text-[18px] font-extrabold text-[#1A1F36]">
                    Popular Nearby (Simulated)
                  </p>
                  <div className="mt-3 space-y-3">
                    <div className="rounded-xl bg-[#FFF8EE] p-3 text-[18px] font-semibold text-[#1A1F36]">
                      Saravana Bhavan • 25 mins
                    </div>
                    <div className="rounded-xl bg-[#FFF8EE] p-3 text-[18px] font-semibold text-[#1A1F36]">
                      A2B Veg Kitchen • 30 mins
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onTriggerUnexpectedScreen("cart_screen")}
                  className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/25 bg-white px-4 py-2 text-[18px] font-bold text-[#2B3A8F]"
                >
                  <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                  <span>Open Cart Tab (Test Wrong Tap)</span>
                </button>
              </motion.div>
            )}

            {screenId === "address_list" && (
              <motion.div
                key="address_list"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="space-y-4"
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onResetFlow}
                    className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/25 bg-white px-4 py-2 text-[18px] font-bold text-[#1A1F36]"
                  >
                    <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                    <span>Back</span>
                  </button>
                  <h3 className="text-[20px] font-extrabold text-[#1A1F36]">
                    Select a Location
                  </h3>
                </div>

                <button
                  id="swiggy-add-address-btn"
                  type="button"
                  onClick={onTapAddNewAddress}
                  className={`inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-3 text-[18px] font-extrabold text-[#1A1F36] ${spotlightRing(
                    "swiggy-add-address-btn"
                  )}`}
                >
                  <Plus className="h-6 w-6" aria-hidden="true" />
                  <span>+ Add New Address</span>
                </button>

                <p className="text-[18px] font-bold text-[#1A1F36]/80">
                  Or tap a saved address:
                </p>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() =>
                      onSelectSavedAddress(
                        "Daughter's House",
                        "22, Gandhi Road, Adyar"
                      )
                    }
                    className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border-2 border-[#2B3A8F]/20 bg-white px-4 py-3 text-left"
                  >
                    <Home className="h-6 w-6 shrink-0 text-[#2B3A8F]" aria-hidden="true" />
                    <span>
                      <span className="block text-[18px] font-extrabold text-[#1A1F36]">
                        Daughter&apos;s House
                      </span>
                      <span className="block text-[18px] text-[#1A1F36]/80">
                        22, Gandhi Road, Adyar
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onSelectSavedAddress("Home", "14, Anna Salai, Chennai")
                    }
                    className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border-2 border-[#2B3A8F]/20 bg-white px-4 py-3 text-left"
                  >
                    <Home className="h-6 w-6 shrink-0 text-[#2B3A8F]" aria-hidden="true" />
                    <span>
                      <span className="block text-[18px] font-extrabold text-[#1A1F36]">
                        Home
                      </span>
                      <span className="block text-[18px] text-[#1A1F36]/80">
                        14, Anna Salai, Chennai
                      </span>
                    </span>
                  </button>
                </div>
              </motion.div>
            )}

            {screenId === "map_pin" && (
              <motion.div
                key="map_pin"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="space-y-4"
              >
                <h3 className="text-[20px] font-extrabold text-[#1A1F36]">
                  Confirm Delivery Location
                </h3>

                <div className="flex items-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/30 bg-white px-3 py-2">
                  <Search className="h-6 w-6 text-[#2B3A8F]" aria-hidden="true" />
                  <input
                    aria-label="Street or area name"
                    type="text"
                    value={streetQuery}
                    onChange={(e) => setStreetQuery(e.target.value)}
                    className="min-h-[44px] w-full bg-transparent text-[18px] font-semibold text-[#1A1F36] focus:outline-none"
                  />
                </div>

                <div className="space-y-2">
                  {STREET_SUGGESTIONS.map((street) => (
                    <button
                      key={street}
                      type="button"
                      onClick={() => setStreetQuery(street)}
                      className="inline-flex min-h-[56px] w-full items-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/20 bg-white px-4 py-2 text-left text-[18px] font-semibold text-[#1A1F36]"
                    >
                      <MapPin className="h-5 w-5 shrink-0 text-[#F28C28]" aria-hidden="true" />
                      <span>{street}</span>
                    </button>
                  ))}
                </div>

                <button
                  id="swiggy-confirm-location-btn"
                  type="button"
                  onClick={() => onConfirmMapPin(streetQuery)}
                  className={`inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-3 text-[18px] font-extrabold text-[#1A1F36] ${spotlightRing(
                    "swiggy-confirm-location-btn"
                  )}`}
                >
                  <Navigation className="h-6 w-6" aria-hidden="true" />
                  <span>Confirm Location</span>
                </button>
              </motion.div>
            )}

            {screenId === "address_details" && (
              <motion.div
                key="address_details"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="space-y-4"
              >
                <h3 className="text-[20px] font-extrabold text-[#1A1F36]">
                  Complete Address Details
                </h3>

                <div className="rounded-2xl bg-white p-3 text-[18px] font-bold text-[#2B3A8F]">
                  Street: {streetQuery}
                </div>

                <div>
                  <label
                    htmlFor="sim-flat-input"
                    className="mb-1 block text-[18px] font-bold text-[#1A1F36]"
                  >
                    House / Flat Number
                  </label>
                  <input
                    id="sim-flat-input"
                    type="text"
                    value={flatNo}
                    onChange={(e) => setFlatNo(e.target.value)}
                    className="min-h-[56px] w-full rounded-2xl border-2 border-[#2B3A8F]/30 bg-white px-4 text-[18px] font-semibold text-[#1A1F36]"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {["Home", "Daughter's House", "Family"].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSaveTag(tag)}
                      className={`inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 px-4 py-2 text-[18px] font-bold ${
                        saveTag === tag
                          ? "border-[#2B3A8F] bg-[#2B3A8F] text-white"
                          : "border-[#2B3A8F]/25 bg-white text-[#1A1F36]"
                      }`}
                    >
                      <Home className="h-5 w-5" aria-hidden="true" />
                      <span>{tag}</span>
                    </button>
                  ))}
                </div>

                <button
                  id="swiggy-save-address-btn"
                  type="button"
                  onClick={() =>
                    onSaveFinalAddress(`${flatNo}, ${streetQuery}`, saveTag)
                  }
                  className={`inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-3 text-[18px] font-extrabold text-[#1A1F36] ${spotlightRing(
                    "swiggy-save-address-btn"
                  )}`}
                >
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                  <span>Save Address</span>
                </button>
              </motion.div>
            )}

            {screenId === "confirmed" && (
              <motion.div
                key="confirmed"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-4"
              >
                <div
                  id="swiggy-confirmed-banner"
                  className={`rounded-3xl border-2 border-[#0E9F8E] bg-white p-5 ${spotlightRing(
                    "swiggy-confirmed-banner"
                  )}`}
                >
                  <div className="flex items-center gap-3 text-[#062B27]">
                    <CheckCircle2
                      className="h-9 w-9 shrink-0 text-[#0E9F8E]"
                      aria-hidden="true"
                    />
                    <h3 className="text-[22px] font-extrabold">
                      Address Updated!
                    </h3>
                  </div>
                  <p className="mt-3 text-[18px] font-bold text-[#2B3A8F]">
                    Delivering to: {activeAddressLabel}
                  </p>
                  <p className="mt-1 text-[18px] text-[#1A1F36]">
                    {activeAddressDetail}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onResetFlow}
                  className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F] bg-white px-4 py-3 text-[18px] font-bold text-[#2B3A8F]"
                >
                  <RotateCcw className="h-5 w-5" aria-hidden="true" />
                  <span>Practice Again</span>
                </button>
              </motion.div>
            )}

            {screenId === "promo_popup" && (
              <motion.div
                key="promo_popup"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-3xl border-4 border-[#2B3A8F] bg-white p-5 shadow-xl"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-[18px] font-extrabold text-[#2B3A8F]">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                    Special Offer Popup
                  </span>
                  <button
                    id="swiggy-close-popup-btn"
                    type="button"
                    onClick={() => onRecoverFromUnexpected("promo_popup")}
                    className={`inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-2 text-[18px] font-extrabold text-[#1A1F36] ${spotlightRing(
                      "swiggy-close-popup-btn"
                    )}`}
                  >
                    <X className="h-6 w-6" aria-hidden="true" />
                    <span>Close X</span>
                  </button>
                </div>
                <p className="mt-4 text-[20px] font-bold text-[#1A1F36]">
                  Get Swiggy One Membership Today!
                </p>
                <p className="mt-2 text-[18px] text-[#1A1F36]/80">
                  (Simulated popup blocking your screen — tap Close X to return
                  safely.)
                </p>
              </motion.div>
            )}

            {screenId === "cart_screen" && (
              <motion.div
                key="cart_screen"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                className="space-y-4"
              >
                <button
                  id="swiggy-back-home-btn"
                  type="button"
                  onClick={() => onRecoverFromUnexpected("cart_screen")}
                  className={`inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-2 text-[18px] font-extrabold text-[#1A1F36] ${spotlightRing(
                    "swiggy-back-home-btn"
                  )}`}
                >
                  <ArrowLeft className="h-6 w-6" aria-hidden="true" />
                  <span>← Back to Home</span>
                </button>
                <div className="rounded-2xl bg-white p-5">
                  <h3 className="text-[20px] font-extrabold text-[#1A1F36]">
                    Your Cart is Empty
                  </h3>
                  <p className="mt-2 text-[18px] text-[#1A1F36]/80">
                    You accidentally tapped the Cart tab. Tap Back to Home above.
                  </p>
                </div>
              </motion.div>
            )}

            {screenId === "gps_permission" && (
              <motion.div
                key="gps_permission"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-4 rounded-3xl border-2 border-[#2B3A8F] bg-white p-5"
              >
                <h3 className="text-[20px] font-extrabold text-[#1A1F36]">
                  Turn on GPS Location?
                </h3>
                <p className="text-[18px] text-[#1A1F36]/80">
                  Your phone is asking for location permission. You can skip and
                  type your street easily.
                </p>
                <button
                  id="swiggy-gps-manual-btn"
                  type="button"
                  onClick={() => onRecoverFromUnexpected("gps_permission")}
                  className={`inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-3 text-[18px] font-extrabold text-[#1A1F36] ${spotlightRing(
                    "swiggy-gps-manual-btn"
                  )}`}
                >
                  <MapPin className="h-6 w-6" aria-hidden="true" />
                  <span>Enter Address Manually</span>
                </button>
              </motion.div>
            )}

            {screenId === "scam_popup" && (
              <motion.div
                key="scam_popup"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-4 rounded-3xl border-4 border-[#1A1F36] bg-white p-5"
              >
                <div className="flex items-center gap-2 text-[#1A1F36]">
                  <ShieldAlert className="h-7 w-7" aria-hidden="true" />
                  <h3 className="text-[20px] font-extrabold">
                    Simulated Suspicious Popup
                  </h3>
                </div>
                <p className="text-[18px] font-semibold text-[#1A1F36]">
                  &ldquo;Claim ₹500 Cashback! Enter your 6-digit OTP to update
                  address!&rdquo;
                </p>
                <button
                  id="swiggy-dismiss-scam-btn"
                  type="button"
                  onClick={() => onRecoverFromUnexpected("scam_popup")}
                  className={`inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-4 py-3 text-[18px] font-extrabold text-white ${spotlightRing(
                    "swiggy-dismiss-scam-btn"
                  )}`}
                >
                  <X className="h-6 w-6" aria-hidden="true" />
                  <span>Close &amp; Ignore</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Controls to test recovery & scam warnings anytime */}
      <div className="w-full max-w-[400px] rounded-2xl border-2 border-[#2B3A8F]/15 bg-white p-4">
        <p className="text-[18px] font-bold text-[#1A1F36]">
          Test Unexpected Screens:
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onTriggerUnexpectedScreen("promo_popup")}
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE] px-3 py-2 text-[18px] font-bold text-[#1A1F36]"
          >
            <Sparkles className="h-5 w-5" aria-hidden="true" />
            <span>Ad Popup</span>
          </button>
          <button
            type="button"
            onClick={() => onTriggerUnexpectedScreen("gps_permission")}
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE] px-3 py-2 text-[18px] font-bold text-[#1A1F36]"
          >
            <MapPin className="h-5 w-5" aria-hidden="true" />
            <span>GPS Prompt</span>
          </button>
          <button
            type="button"
            onClick={() => onTriggerUnexpectedScreen("scam_popup")}
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE] px-3 py-2 text-[18px] font-bold text-[#1A1F36]"
          >
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            <span>Fake OTP</span>
          </button>
          <button
            type="button"
            onClick={onResetFlow}
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE] px-3 py-2 text-[18px] font-bold text-[#1A1F36]"
          >
            <RotateCcw className="h-5 w-5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </section>
  );
}
