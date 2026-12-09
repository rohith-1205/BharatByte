/**
 * Calm side panel shown next to the elder home on large screens only (lg+).
 * Explains how BharatByte works, its safety promises and languages, and links
 * to the practice screens. Pure static content: no state, no network.
 */
import Link from "next/link";
import { ArrowRight, Languages, ShieldCheck, Sparkles } from "lucide-react";

const HOW_IT_WORKS = [
  "Say what you need.",
  "Follow one step at a time.",
  "Your family can help or teach new tasks.",
];

// One brand colour per step number keeps the list lively but calm.
const STEP_BADGE_COLOURS = [
  "bg-saffron text-[#1A1F36]",
  "bg-teal text-[#062B27]",
  "bg-indigo text-white",
];

export function HomeSidePanel() {
  return (
    <aside
      aria-label="About BharatByte"
      className="hidden space-y-5 lg:block"
    >
      <section className="bb-card space-y-3 border-2 border-saffron/40 bg-white p-5">
        <h2 className="inline-flex items-center gap-2 text-[22px] font-extrabold text-indigo">
          <Sparkles className="h-6 w-6 text-saffron" aria-hidden="true" />
          How it works
        </h2>
        <ol className="space-y-3">
          {HOW_IT_WORKS.map((text, i) => (
            <li key={text} className="flex items-start gap-3 text-[18px] font-semibold">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-extrabold ${STEP_BADGE_COLOURS[i]}`}
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="bb-card space-y-3 border-2 border-teal/40 bg-white p-5">
        <h2 className="inline-flex items-center gap-2 text-[22px] font-extrabold text-indigo">
          <ShieldCheck className="h-6 w-6 text-teal" aria-hidden="true" />
          Safety
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-[18px] font-medium">
          <li>BharatByte never asks for your OTP or PIN.</li>
          <li>
            To report cyber fraud, call{" "}
            <a
              href="tel:1930"
              className="font-extrabold text-indigo underline underline-offset-4"
            >
              1930
            </a>
            .
          </li>
          <li>Screenshots are read only on your phone.</li>
        </ul>
      </section>

      <section className="bb-card space-y-2 border-2 border-indigo/25 bg-white p-5">
        <h2 className="inline-flex items-center gap-2 text-[22px] font-extrabold text-indigo">
          <Languages className="h-6 w-6 text-indigo" aria-hidden="true" />
          Languages
        </h2>
        <p className="text-[18px] font-medium">
          Tamil, Hindi, English and mixed speech.
        </p>
      </section>

      <Link
        href="/practice"
        className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-indigo px-5 py-3 text-[18px] font-extrabold text-white shadow hover:brightness-110"
      >
        <span>Try the practice screens</span>
        <ArrowRight className="h-5 w-5" aria-hidden="true" />
      </Link>
    </aside>
  );
}
