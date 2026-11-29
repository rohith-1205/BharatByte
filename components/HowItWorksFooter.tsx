/**
 * "How it works" 4-step pipeline section + privacy guarantee, and site Footer
 * with team credit, Wispr Flow note, GitHub link, simulation disclosure, and 1930 helpline.
 */
"use client";

import {
  ArrowRight,
  Compass,
  Lock,
  Mic,
  Phone,
  ShieldCheck,
  Volume2,
} from "lucide-react";
import { BharatByteMark } from "@/components/BharatByteMark";

const FLOW_STEPS = [
  {
    num: "1",
    title: "Speak",
    detail: "Speak in Tamil, Hindi, English, or mixed speech.",
    Icon: Mic,
  },
  {
    num: "2",
    title: "We check for safety",
    detail: "Deterministic rules scan for OTP, remote-app, or urgency scams.",
    Icon: ShieldCheck,
  },
  {
    num: "3",
    title: "We find your step",
    detail: "Rules match commands, tasks, and screen buttons in fixed guides.",
    Icon: Compass,
  },
  {
    num: "4",
    title: "We guide you aloud",
    detail: "Reads one calm instruction in large text and slow speech.",
    Icon: Volume2,
  },
];

export function HowItWorksFooter() {
  return (
    <>
      <section
        aria-label="How BharatByte works"
        className="mx-auto max-w-6xl px-4 pb-8 pt-2"
      >
        <div className="rounded-3xl border-2 border-indigo/20 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-[24px] font-extrabold text-indigo">
            How it works
          </h2>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-4">
            {FLOW_STEPS.map(({ num, title, detail, Icon }, idx) => (
              <div
                key={title}
                className="relative flex flex-col gap-2 rounded-2xl border-2 border-indigo/15 bg-cream p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo text-[18px] font-extrabold text-white">
                    {num}
                  </span>
                  <Icon className="h-6 w-6 text-indigo" aria-hidden="true" />
                </div>
                <h3 className="text-[19px] font-extrabold text-[#1A1F36]">
                  {title}
                </h3>
                <p className="text-[18px] font-medium leading-snug text-[#1A1F36]/80">
                  {detail}
                </p>
                {idx < FLOW_STEPS.length - 1 && (
                  <ArrowRight
                    className="hidden h-5 w-5 text-indigo/50 md:absolute md:-right-3.5 md:top-1/2 md:block md:-translate-y-1/2"
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-center gap-3 rounded-2xl border-2 border-teal bg-teal/10 px-4 py-3 text-[18px] font-bold text-[#062B27]">
            <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
            <p>
              OTPs and PINs are removed before anything is processed. No audio
              is stored.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t-2 border-indigo/15 bg-white px-4 py-6 text-[18px] text-[#1A1F36]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-extrabold text-indigo">
              <BharatByteMark className="h-7 w-7" />
              <span>BharatByte</span>
              <span className="font-semibold text-[#1A1F36]">
                · Built by voice with Wispr Flow
              </span>
            </div>
            <p className="text-[18px] font-medium text-[#1A1F36]/80">
              Screens are simulated for demonstration.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <a
              href="https://github.com/rohith-1205/BharatByte"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center font-bold text-indigo underline underline-offset-4"
            >
              GitHub
            </a>
            <a
              href="tel:1930"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-rose/40 bg-[#FFF5F6] px-3 py-1.5 font-extrabold text-[#9E1629]"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              <span>Cyber-fraud helpline: 1930</span>
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
