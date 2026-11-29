/**
 * Top Hero section + 3-card "The Problem" strip for hackathon visitors and elders.
 * Communicates audience, core value proposition, primary/secondary CTAs, and trust proofs.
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
  tone: "indigo" | "saffron" | "safety";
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
    tone: "safety",
  },
];

export function HeroSection({ onWatchKamala, onTryVoice }: HeroSectionProps) {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pt-6">
      <section
        aria-label="Hero introduction"
        className="rounded-3xl border-2 border-indigo/15 bg-white p-6 shadow-md sm:p-8"
      >
        <div className="max-w-4xl space-y-4">
          <h2 className="text-[28px] font-extrabold leading-tight tracking-tight text-indigo sm:text-[36px]">
            When an app confuses your parents, BharatByte talks them through it.
          </h2>

          <p className="text-[19px] font-medium leading-relaxed text-[#1A1F36] sm:text-[21px]">
            A voice helper for elderly Indians. They speak in Tamil, Hindi or
            English; BharatByte guides them step by step, warns them about
            scams, and messages family only if they ask.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onWatchKamala}
              aria-label="Watch it help Kamala (60 sec)"
              className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-saffron px-6 py-3 text-[18px] font-extrabold text-[#1A1F36] shadow transition hover:brightness-95"
            >
              <Play className="h-5 w-5" aria-hidden="true" />
              <span>Watch it help Kamala (60 sec)</span>
            </button>

            <button
              type="button"
              onClick={onTryVoice}
              aria-label="Try it with your voice"
              className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo bg-cream px-6 py-3 text-[18px] font-extrabold text-indigo transition hover:bg-indigo hover:text-white"
            >
              <Mic className="h-5 w-5" aria-hidden="true" />
              <span>Try it with your voice</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            {PROOF_CHIPS.map((chip) => (
              <span
                key={chip}
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo/20 bg-cream px-3.5 py-1.5 text-[16px] font-bold text-indigo"
              >
                <ShieldCheck
                  className="h-4 w-4 text-[#0A6E62]"
                  aria-hidden="true"
                />
                <span>{chip}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      <section aria-label="The problem we solve">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PROBLEM_CARDS.map(({ title, body, Icon, tone }) => {
            const borderClass =
              tone === "safety"
                ? "border-rose/40 bg-[#FFF5F6]"
                : tone === "saffron"
                  ? "border-saffron/50 bg-white"
                  : "border-indigo/20 bg-white";
            const badgeClass =
              tone === "safety"
                ? "bg-rose text-white"
                : tone === "saffron"
                  ? "bg-saffron text-[#1A1F36]"
                  : "bg-indigo text-white";

            return (
              <div
                key={title}
                className={`flex items-start gap-3 rounded-2xl border-2 p-4 shadow-sm ${borderClass}`}
              >
                <span
                  className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${badgeClass}`}
                >
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-[19px] font-extrabold text-[#1A1F36]">
                    {title}
                  </h3>
                  <p className="text-[18px] font-medium text-[#1A1F36]/80">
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
