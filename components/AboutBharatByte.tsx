/**
 * "About BharatByte": how it works, the safety promises (with the 1930 cyber-fraud
 * helpline), languages, and team credits. Opened from Settings. Static content only.
 */
import type { ReactNode } from "react";
import { Code2, Languages, ListOrdered, ShieldCheck, type LucideIcon } from "lucide-react";
import { MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

const REPOSITORY_URL = "https://github.com/rohith-1205/BharatByte";

/** One quiet titled block inside the About page. */
function AboutBlock({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-card border border-line bg-surface p-4">
      <h3 className="flex items-center gap-2 text-[calc(22px*var(--text-scale))] font-bold text-ink">
        <Icon className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
        {title}
      </h3>
      {children}
    </section>
  );
}

/** The cyber-fraud helpline sentence with a tap-to-call 1930 link. */
export function HelplineLine({ lang }: { lang: Lang }) {
  return (
    <p className="type-body">
      {MESSAGES.helplineLine[lang]}{" "}
      <a
        href="tel:1930"
        className="font-bold text-primary underline underline-offset-4 hover:text-primary-hover"
      >
        1930
      </a>
      .
    </p>
  );
}

export function AboutBharatByte({ lang }: { lang: Lang }) {
  const steps = [MESSAGES.aboutStep1[lang], MESSAGES.aboutStep2[lang], MESSAGES.aboutStep3[lang]];
  return (
    <aside aria-label="About BharatByte" className="space-y-4">
      <AboutBlock icon={ListOrdered} title={MESSAGES.aboutHowTitle[lang]}>
        <ol className="space-y-3">
          {steps.map((text, i) => (
            <li key={text} className="type-body flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft font-bold text-primary"
              >
                {i + 1}
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </AboutBlock>

      <AboutBlock icon={ShieldCheck} title={MESSAGES.aboutSafetyTitle[lang]}>
        <ul className="type-body list-disc space-y-2 pl-6">
          <li>{MESSAGES.aboutNoOtp[lang]}</li>
          <li>{MESSAGES.aboutScreens[lang]}</li>
        </ul>
        <HelplineLine lang={lang} />
      </AboutBlock>

      <AboutBlock icon={Languages} title={MESSAGES.aboutLanguagesTitle[lang]}>
        <p className="type-body">{MESSAGES.aboutLanguagesBody[lang]}</p>
      </AboutBlock>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[16px] text-muted">
        <span>Team BharatByte</span>
        <a
          href={REPOSITORY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-2 font-bold text-primary underline underline-offset-4 hover:text-primary-hover"
        >
          <Code2 className="h-5 w-5" aria-hidden="true" />
          <span>Source code on GitHub</span>
        </a>
      </div>
    </aside>
  );
}
