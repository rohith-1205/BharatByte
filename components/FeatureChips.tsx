/**
 * Four live-illuminating feature chips displayed above the conversation panel.
 * Highlights whichever capability is active right now ("Talk me through it",
 * "Tell me what you see", "Keep me safe", or "Call my family").
 */
"use client";

import { Eye, MessageCircleHeart, PhoneForwarded, ShieldAlert } from "lucide-react";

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
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {FEATURES.map(({ id, label, description, Icon }) => {
          const isActive = activeFeature === id;
          const isSafety = id === "safety";

          const cardStyle = isActive
            ? isSafety
              ? "border-rose bg-[#FFF1F3] text-[#9E1629] shadow-md ring-2 ring-rose/40"
              : "border-teal bg-teal/15 text-[#062B27] shadow-md ring-2 ring-teal/40"
            : "border-indigo/20 bg-white text-[#1A1F36]";

          const iconWrapStyle = isActive
            ? isSafety
              ? "bg-rose text-white"
              : "bg-teal text-[#062B27]"
            : "bg-cream text-indigo";

          return (
            <div
              key={id}
              title={description}
              tabIndex={0}
              data-feature-active={isActive ? "true" : "false"}
              className={`group relative flex items-center gap-3 rounded-2xl border-2 px-4 py-3 transition ${cardStyle}`}
            >
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconWrapStyle}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[18px] font-extrabold leading-tight">
                    {label}
                  </span>
                  {isActive && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-extrabold uppercase tracking-wide ${
                        isSafety
                          ? "bg-rose text-white"
                          : "bg-indigo text-white"
                      }`}
                    >
                      Live
                    </span>
                  )}
                </div>
                <p className="mt-0.5 hidden text-[14px] font-medium opacity-85 group-hover:block group-focus-visible:block">
                  {description}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
