/**
 * Regression tests for responsive layout, header dropdown layering, bottom-nav icon
 * alignment, text-input shrinking, and word-level wrapping (no letter-by-letter breaks).
 */
import React from "react";
import fs from "node:fs";
import path from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppHeader } from "@/components/AppHeader";
import { ElderBottomNav } from "@/components/ElderBottomNav";
import { TextFallbackBar } from "@/components/TextFallbackBar";

describe("Responsive layout and layering regressions", () => {
  afterEach(() => {
    cleanup();
  });

  it("keeps globals.css free of overflow-wrap: anywhere so flex labels never break letter-by-letter", () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), "app", "globals.css"),
      "utf8"
    );
    expect(css).not.toMatch(/overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/overflow-wrap:\s*break-word/);
  });

  it("does not clip the LanguagePill dropdown with overflow-hidden on HeaderBand and layers above content", () => {
    render(
      <AppHeader lang="ta" connectedFamilyName={null} onSelectLang={vi.fn()} overlap />
    );

    const header = screen.getByRole("banner");
    expect(header.className).not.toContain("overflow-hidden");
    expect(header.className).toContain("z-30");

    fireEvent.click(
      screen.getByRole("button", { name: /^மொழியை மாற்று/ })
    );
    expect(screen.getByRole("button", { name: "English" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "தமிழ்" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "हिन्दी" })).toBeInTheDocument();
  });

  it("renders ElderBottomNav tabs top-aligned so icons share a uniform baseline across languages", () => {
    const { container } = render(
      <ElderBottomNav
        lang="ta"
        onShowMyScreen={vi.fn()}
        onOpenMyFamily={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    );
    const tabs = container.querySelectorAll("nav a, nav button");
    expect(tabs).toHaveLength(4);
    tabs.forEach((tab) => {
      expect(tab.className).toContain("justify-start");
      expect(tab.className).toContain("min-w-0");
    });
  });

  it("allows TextFallbackBar input to shrink cleanly without overflowing narrow cards", () => {
    const { container } = render(
      <TextFallbackBar
        inputId="layout-test-input"
        lang="ta"
        onSubmitText={vi.fn()}
        onDone={vi.fn()}
        onRepeat={vi.fn()}
        onHelp={vi.fn()}
      />
    );
    const input = container.querySelector("#layout-test-input") as HTMLInputElement;
    expect(input.className).toContain("min-w-0");
    expect(input.className).toContain("w-full");
  });
});
