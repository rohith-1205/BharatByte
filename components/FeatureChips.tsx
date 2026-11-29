/**
 * Four live-illuminating feature chips displayed above the conversation panel.
 * Highlights whichever capability is active right now ("Talk me through it",
 * "Tell me what you see", "Keep me safe", or "Call my family") with a gentle glow.
 */
"use client";

import { Eye, MessageCircleHeart, PhoneForwarded, ShieldAlert } from "lucide-react";
import { motion } from "framer-motion";

export type ActiveFeatureId = "guide" | "see" | "safety" | "family" | null;

interface FeatureChipsProps {
  activeFeature: ActiveFeatureId;
}

const FEATURES: Array<{
  id: Exclude<ActiveFeatureId, null>;
  label: string;
  description: string;
  Icon: typeof MessageCircleHeart;
}> = [
  {
    id: "guide",
    label: "Talk me through it",
    description: "Gives one calm spoken step at a time from a fixed app guide.",
    Icon: MessageCircleHeart,
  },
  {
    id: "see",
    label: "Tell me what you see",
    description: "Matches the buttons on your screen when a layout looks unfamiliar.",
    Icon: Eye,
  },
  {
    id: "safety",
    label: "Keep me safe",
    description: "Detects OTP, PIN, remote-app, and urgent money scam situations.",
    Icon: ShieldAlert,
  },
  {
    id: "family",
    label: "Call my family",
    description: "Drafts a ready WhatsApp message with your exact step if you ask for help.",
    Icon: PhoneForwarded,
  },
];

export function FeatureChips({ activeFeature }: FeatureChipsProps) {
  return (
    <section aria-label="BharatByte live features" className="w-full">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {FEATURES.map(({ id, label, description, Icon }) => {
          const isActive = activeFeature === id;
          const isSafety = id === "safety";

          const cardStyle = isActive
            ? isSafety
              ? "border-rose bg-[#FFF1F3] text-[#9E1629]"
              : "border-teal bg-teal/15 text-[#062B27]"
            : "border-[#E5DAC5] bg-white text-[#1A1F36]";

          const iconWrapStyle = isActive
            ? isSafety
              ? "bg-rose text-white"
              : "bg-teal text-[#062B27]"
            : "bg-cream text-indigo";

          const glowShadow = isActive
            ? isSafety
              ? [
                  "0 0 0 2px rgba(215, 38, 61, 0.25)",
                  "0 0 18px 2px rgba(215, 38, 61, 0.32)",
                  "0 0 0 2px rgba(215, 38, 61, 0.25)",
                ]
              : [
                  "0 0 0 2px rgba(14, 159, 142, 0.25)",
                  "0 0 18px 2px rgba(14, 159, 142, 0.30)",
                  "0 0 0 2px rgba(14, 159, 142, 0.25)",
                ]
            : "0 2px 10px rgba(43, 58, 143, 0.05)";

          return (
            <motion.div
              key={id}
              title={description}
              tabIndex={0}
              data-feature-active={isActive ? "true" : "false"}
              animate={{ boxShadow: glowShadow }}
              transition={
                isActive
                  ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 0.2 }
              }
              className={`group relative flex items-center gap-4 rounded-[16px] border p-4 transition-colors ${cardStyle}`}
            >
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconWrapStyle}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="type-body font-extrabold leading-tight">
                    {label}
                  </span>
                  {isActive && (
                    <span
                      className={`type-meta inline-flex items-center rounded-full px-2.5 py-0.5 font-extrabold uppercase tracking-wide ${
                        isSafety
                          ? "bg-rose text-white"
                          : "bg-indigo text-white"
                      }`}
                    >
                      Live
                    </span>
                  )}
                </div>
                <p className="type-meta mt-1 hidden font-medium opacity-85 group-hover:block group-focus-visible:block">
                  {description}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
