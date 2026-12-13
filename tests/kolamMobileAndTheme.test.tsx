/**
 * Verifies the "Kolam and marigold" design tokens, centralized motion timings,
 * marigold accent discipline, and elder UI rendering under larger text (200% scale)
 * across English, Tamil, and Hindi without truncation.
 */
import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";
import { ElderBottomNav } from "@/components/ElderBottomNav";
import { SafetyCard } from "@/components/SafetyCard";
import { SuccessCard } from "@/components/SuccessCard";
import {
  MESSAGES,
  formatCompletionTitle,
  pickStartPhraseForLang,
} from "@/lib/messages";
import { MOTION_TIMINGS } from "@/lib/motion";

const ROOT = process.cwd();

describe("Kolam and marigold design system & mobile UX", () => {
  it("defines exact Kolam & marigold tokens, text scaling, and reduced-motion rules in globals.css", () => {
    const css = fs.readFileSync(path.join(ROOT, "app", "globals.css"), "utf8");

    expect(css).toContain("#FBF3E3");
    expect(css).toContain("#FFFDF8");
    expect(css).toContain("#EADCC2");
    expect(css).toContain("#1B1D2E");
    expect(css).toContain("#5C5A6E");
    expect(css).toContain("#1C2260");
    expect(css).toContain("#F2A12E");
    expect(css).toContain("#0D7A6C");
    expect(css).toContain("#C77A00");
    expect(css).toContain("#B3261E");
    expect(css).toContain("var(--text-scale)");
    expect(css).toContain("overflow-wrap: break-word");
    expect(css).toContain("touch-action: manipulation");
    expect(css).toContain(".bb-kolam-dots");
    expect(css).toContain("prefers-reduced-motion: reduce");
  });

  it("keeps centralized Kolam & marigold motion timings in lib/motion.ts", () => {
    expect(MOTION_TIMINGS.listeningRingSec).toBe(2.6);
    expect(MOTION_TIMINGS.targetPulseSec).toBe(1.8);
    expect(MOTION_TIMINGS.stepFillMs).toBe(600);
    expect(MOTION_TIMINGS.kolamPetalMs).toBe(400);
    expect(MOTION_TIMINGS.completionTickSec).toBe(0.4);
    expect(MOTION_TIMINGS.sheetSlideSec).toBe(0.4);
    expect(MOTION_TIMINGS.cardFadeUpSec).toBe(0.35);
    expect(MOTION_TIMINGS.buttonPressSec).toBe(0.1);
  });

  it("limits bg-accent / text-accent strictly to mic and target-ring surfaces", () => {
    const allowedFiles = new Set([
      path.join("app", "globals.css"),
      path.join("app", "opengraph-image.tsx"),
      path.join("components", "ElderHome.tsx"),
      path.join("components", "BottomSheet.tsx"),
      path.join("components", "ScreenHelp.tsx"),
    ]);

    function walk(dir: string): string[] {
      const files: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (full.includes(path.join("components", "screens"))) continue;
        if (entry.isDirectory()) {
          files.push(...walk(full));
        } else if (/\.(tsx|ts|css)$/.test(full)) {
          files.push(full);
        }
      }
      return files;
    }

    const hits: string[] = [];
    for (const file of [...walk(path.join(ROOT, "app")), ...walk(path.join(ROOT, "components"))]) {
      const rel = path.relative(ROOT, file);
      if (allowedFiles.has(rel)) continue;
      const content = fs.readFileSync(file, "utf8");
      if (/\b(?:bg-accent|text-accent|border-accent)\b/.test(content)) {
        hits.push(rel);
      }
    }

    expect(hits).toEqual([]);
  });

  it("renders SuccessCard with decorative Kolam and wrapping trilingual completion copy under 200% text scale", () => {
    document.documentElement.dataset.largerText = "true";
    document.documentElement.style.setProperty("--text-scale", "1.35");

    for (const lang of ["en", "ta", "hi"] as const) {
      const { unmount, container } = render(
        <SuccessCard
          inline
          lang={lang}
          stepCount={4}
          startPhrase="Swiggy address"
          actionLabel="Back to home"
          onRestart={vi.fn()}
        />,
      );

      const expectedTitle = formatCompletionTitle(lang, 4);
      const heading = screen.getByRole("heading", { name: expectedTitle });
      expect(heading.className).not.toContain("truncate");
      expect(heading.className).not.toContain("line-clamp-");

      const svgs = container.querySelectorAll("svg[aria-hidden='true']");
      expect(svgs.length).toBeGreaterThanOrEqual(2);

      const btn = screen.getByRole("button", { name: "Back to home" });
      expect(btn.className).toContain("min-h-16");
      unmount();
    }

    delete document.documentElement.dataset.largerText;
    document.documentElement.style.removeProperty("--text-scale");
  });

  it("renders SafetyCard with single urgent role=alert heading and full trilingual reasons under 200% text scale", () => {
    document.documentElement.dataset.largerText = "true";
    document.documentElement.style.setProperty("--text-scale", "1.35");

    for (const lang of ["en", "ta", "hi"] as const) {
      const { unmount } = render(
        <SafetyCard
          inline
          lang={lang}
          reason="remote_app"
          onContinue={vi.fn()}
        />,
      );

      // Only the urgent warning heading holds role="alert".
      const alerts = screen.getAllByRole("alert");
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toHaveTextContent(MESSAGES.safetyBase[lang]);

      expect(screen.getByText(MESSAGES.scamWhyStoppedTitle[lang])).toBeInTheDocument();
      expect(screen.getByText(MESSAGES.scamRightThingLine[lang])).toBeInTheDocument();

      const tellBtn = screen.getByRole("button", {
        name: MESSAGES.scamTellFamilyNowBtn[lang],
      });
      expect(tellBtn.className).toContain("min-h-16");
      expect(screen.getByRole("link", { name: "Call 1930" })).toHaveAttribute(
        "href",
        "tel:1930",
      );
      unmount();
    }

    delete document.documentElement.dataset.largerText;
    document.documentElement.style.removeProperty("--text-scale");
  });

  it("picks a multi-word start phrase in the reply language, omits duplicate completion line, and renders bilingual bottom nav", () => {
    expect(
      pickStartPhraseForLang(["address", "change address", "முகவரி மாற்ற", "पता बदलना"], "en")
    ).toBe("change address");
    expect(
      pickStartPhraseForLang(["address", "change address", "முகவரி மாற்ற", "पता बदलना"], "ta")
    ).toBe("முகவரி மாற்ற");
    expect(
      pickStartPhraseForLang(["ஆட்டோ", "cab book pannanum", "book an auto"], "ta")
    ).toBeNull();

    const { unmount: unmountSuccess } = render(
      <SuccessCard
        inline
        lang="en"
        stepCount={4}
        startPhrase={null}
        message="Done. You finished 'Book an Uber Ride' on Uber."
        actionLabel="Back to home"
        onRestart={vi.fn()}
      />
    );
    expect(screen.queryByText("Done. You finished 'Book an Uber Ride' on Uber.")).toBeNull();
    unmountSuccess();

    render(
      <ElderBottomNav
        lang="ta"
        onShowMyScreen={vi.fn()}
        onOpenMyFamily={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    );
    const nav = screen.getByRole("navigation", { name: MESSAGES.navLandmarkAria.ta });
    expect(nav).toHaveTextContent("முகப்பு");
    expect(nav).toHaveTextContent("Home");
    expect(nav).toHaveTextContent("திரை");
    expect(nav).toHaveTextContent("Screen");
    expect(
      screen.getByRole("button", { name: MESSAGES.showMyScreenAria.ta })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: MESSAGES.openSettingsAria.ta })
    ).toBeInTheDocument();
  });

  it("updates document.documentElement.lang on load and explicit change while keeping SSR HTML lang='en'", async () => {
    const layoutSrc = fs.readFileSync(path.join(ROOT, "app", "layout.tsx"), "utf8");
    expect(layoutSrc).toContain('<html lang="en">');

    document.documentElement.lang = "en";
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "ta", onboarded: true, largerText: false, pilotMode: false })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false, llm: false, vision: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    );
    try {
      const { unmount } = render(<HomePage />);
      await screen.findByRole("button", { name: MESSAGES.tapToSpeakBtn.ta });
      expect(document.documentElement.lang).toBe("ta");

      fireEvent.click(
        screen.getByRole("button", { name: new RegExp(MESSAGES.changeLanguageAria.ta) })
      );
      fireEvent.click(screen.getByRole("button", { name: "हिन्दी" }));
      expect(document.documentElement.lang).toBe("hi");
      unmount();
    } finally {
      vi.unstubAllGlobals();
      window.localStorage.clear();
    }
  });
});
