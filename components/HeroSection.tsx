/**
 * Top Hero section + 3-card "The Problem" strip for hackathon visitors and elders.
 * Features a subtle low-opacity kolam/rangoli dot lattice motif behind the hero only
 * and a gentle Framer Motion fade-up entrance (respecting prefers-reduced-motion).
 */
"use client";

import {
  HelpCircle,
  Mic,
  PhoneMissed,
  Play,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { motion } from "framer-motion";

interface HeroSectionProps {
  onWatchKamala: () => void;
  onTryVoice: () => void;
}

const PROOF_CHIPS = [
  "Works without any API key",
  "Tamil · Hindi · English · mixed",
  "Never asks for OTP or PIN",
];

const PROBLEM_CARDS: Array<{
  title: string;
  body: string;
  Icon: typeof HelpCircle;
  tone: "indigo" | "saffron" | "teal";
}> = [
  {
    title: "Stuck on a new screen",
    body: "A missing button stops them halfway.",
    Icon: HelpCircle,
    tone: "indigo",
  },
  {
    title: "Waiting for a callback",
    body: "Children become full-time tech support.",
    Icon: PhoneMissed,
    tone: "saffron",
  },
  {
    title: "Scams strike in that moment",
    body: "A caller asks for the OTP.",
    Icon: ShieldAlert,
    tone: "teal",
  },
];

function KolamHeroMotif() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern
          id="kolam-lattice"
          width="48"
          height="48"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="24" cy="24" r="2.2" fill="#2B3A8F" />
          <circle cx="8" cy="8" r="1.4" fill="#F28C28" />
          <circle cx="40" cy="8" r="1.4" fill="#F28C28" />
          <circle cx="8" cy="40" r="1.4" fill="#F28C28" />
          <circle cx="40" cy="40" r="1.4" fill="#F28C28" />
          <path
            d="M24 8C32.8 8 40 15.2 40 24C40 32.8 32.8 40 24 40C15.2 40 8 32.8 8 24C8 15.2 15.2 8 24 8Z"
            fill="none"
            stroke="#2B3A8F"
            strokeWidth="1"
            strokeDasharray="2 4"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#kolam-lattice)" />
    </svg>
  );
}

export function HeroSection({ onWatchKamala, onTryVoice }: HeroSectionProps) {
  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 pt-8 sm:px-6">
      <section
        aria-label="Hero introduction"
        className="bb-card relative overflow-hidden p-6 sm:p-8"
      >
        <KolamHeroMotif />

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="relative z-10 max-w-4xl space-y-4"
        >
          <h2 className="type-hero text-indigo">
            When an app confuses your parents, BharatByte talks them through it.
          </h2>

          <p className="type-body font-medium text-[#1A1F36] sm:text-[calc(20px*var(--text-scale))]">
            A voice helper for elderly Indians. They speak in Tamil, Hindi or
            English; BharatByte guides them step by step, warns them about
            scams, and messages family only if they ask.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={onWatchKamala}
              aria-label="Watch it help Kamala (60 sec)"
              className="type-body inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-saffron px-6 py-3 font-extrabold text-[#1A1F36] shadow-sm transition hover:brightness-95"
            >
              <Play className="h-5 w-5" aria-hidden="true" />
              <span>Watch it help Kamala (60 sec)</span>
            </button>

            <button
              type="button"
              onClick={onTryVoice}
              aria-label="Try it with your voice"
              className="type-body inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo bg-cream px-6 py-3 font-extrabold text-indigo transition hover:bg-indigo hover:text-white"
            >
              <Mic className="h-5 w-5" aria-hidden="true" />
              <span>Try it with your voice</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {PROOF_CHIPS.map((chip) => (
              <span
                key={chip}
                className="type-chip inline-flex items-center gap-2 rounded-full border border-[#E5DAC5] bg-cream px-4 py-1.5 font-bold text-indigo"
              >
                <ShieldCheck
                  className="h-4 w-4 text-[#0A6E62]"
                  aria-hidden="true"
                />
                <span>{chip}</span>
              </span>
            ))}
          </div>
        </motion.div>
      </section>

      <section aria-label="The problem we solve">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PROBLEM_CARDS.map(({ title, body, Icon, tone }) => {
            const badgeClass =
              tone === "teal"
                ? "bg-teal text-[#062B27]"
                : tone === "saffron"
                  ? "bg-saffron text-[#1A1F36]"
                  : "bg-indigo text-white";

            return (
              <div key={title} className="bb-card flex items-start gap-4">
                <span
                  className={`mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${badgeClass}`}
                >
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="type-body font-extrabold text-[#1A1F36]">
                    {title}
                  </h3>
                  <p className="type-body font-medium text-[#1A1F36]/80">
                    {body}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
