/**
 * Small footer shown on wide screens only (lg+): team name and a link to the
 * public GitHub repository.
 */
import { Code2 } from "lucide-react";

const REPOSITORY_URL = "https://github.com/rohith-1205/BharatByte";

export function SiteFooter() {
  return (
    <footer className="mt-10 hidden border-t border-[#E5DAC5] bg-white/70 lg:block">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-6 py-4 text-[16px] font-semibold text-[#475569]">
        <span>Team BharatByte</span>
        <a
          href={REPOSITORY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-2 font-bold text-indigo underline underline-offset-4"
        >
          <Code2 className="h-5 w-5" aria-hidden="true" />
          <span>Source code on GitHub</span>
        </a>
      </div>
    </footer>
  );
}
