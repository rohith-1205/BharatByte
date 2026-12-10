/**
 * Acceptance tests completing Section A coverage (A1, A2, A5, A6, A9, A10, A11):
 * BharatByte home logo link, About page (team credit + GitHub link) and bottom nav,
 * PWA manifest + icon files, service worker config & no /share-target route,
 * GlobalError + NotFound across en/ta/hi, /api/health down log redaction, and
 * /screen ?debug=1 word list visibility.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";

const ocrMocks = vi.hoisted(() => ({
  MAX_SCREENSHOT_SIDE: 2400,
  readScreenshot: vi.fn(),
}));

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/screen/ocr", () => ocrMocks);
vi.mock("@/lib/speech", () => speechMocks);

import GlobalError from "@/app/global-error";
import NotFound from "@/app/not-found";
import manifest from "@/app/manifest";
import { GET as getHealth } from "@/app/api/health/route";
import { AboutBharatByte } from "@/components/AboutBharatByte";
import { ElderBottomNav } from "@/components/ElderBottomNav";
import { ScreenHelp } from "@/components/ScreenHelp";
import { AppHeader } from "@/components/AppHeader";
import { swiggyChangeAddressGuide } from "@/lib/guides";
import { MESSAGES } from "@/lib/messages";
import { setTestDb } from "@/lib/db/client";
import nextConfig from "@/next.config";

describe("Section A acceptance checks", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    setTestDb(null);
    vi.restoreAllMocks();
  });

  it("A1 & A2: header logo links home, bottom nav has the four tabs, About credits the team and links to GitHub", () => {
    render(
      <>
        <AppHeader lang="en" onSelectLang={vi.fn()} />
        <ElderBottomNav
          lang="en"
          onShowMyScreen={vi.fn()}
          onOpenMyFamily={vi.fn()}
          onOpenSettings={vi.fn()}
        />
        <AboutBharatByte lang="en" />
      </>
    );

    expect(screen.getByRole("link", { name: "BharatByte home" })).toHaveAttribute(
      "href",
      "/"
    );
    expect(screen.getByText("Not connected")).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(nav.className).toContain("fixed");
    expect(nav).toHaveTextContent("Home");
    // Short one-line labels; the full names stay as the buttons' accessible names
    expect(nav).toHaveTextContent("Screen");
    expect(within(nav).getByRole("button", { name: "Show my screen" })).toBeInTheDocument();
    expect(nav).toHaveTextContent("Family");
    expect(within(nav).getByRole("button", { name: "My family" })).toBeInTheDocument();
    expect(nav).toHaveTextContent("Settings");

    const aside = screen.getByRole("complementary", { name: "About BharatByte" });
    expect(aside).toHaveTextContent("Team BharatByte");
    const ghLink = screen.getByRole("link", { name: "Source code on GitHub" });
    expect(ghLink).toHaveAttribute(
      "href",
      expect.stringMatching(/^https:\/\/github\.com\//)
    );
  });

  it("A5: web manifest defines BharatByte PWA fields, PNG/maskable icons, and POST /share-target", () => {
    const m = manifest();
    expect(m.name).toBe("BharatByte");
    expect(m.short_name).toBe("BharatByte");
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.theme_color).toBe("#2B3A8F");
    expect(m.background_color).toBe("#FFF8EE");

    expect(m.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sizes: "192x192", purpose: "any" }),
        expect.objectContaining({ sizes: "512x512", purpose: "any" }),
        expect.objectContaining({ sizes: "192x192", purpose: "maskable" }),
        expect.objectContaining({ sizes: "512x512", purpose: "maskable" }),
      ])
    );

    for (const icon of m.icons ?? []) {
      const iconPath = path.join(process.cwd(), "public", icon.src.replace(/^\//, ""));
      expect(fs.existsSync(iconPath)).toBe(true);
    }

    expect(m.share_target).toEqual({
      action: "/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        files: [{ name: "screenshot", accept: ["image/*"] }],
      },
    });
  });

  it("A6: service worker handles POST /share-target in Cache Storage with 303 redirect and has no server route", () => {
    const swSource = fs.readFileSync(path.join(process.cwd(), "app/sw.ts"), "utf8");
    expect(swSource).toContain("/share-target");
    expect(swSource).toContain("caches.open");
    expect(swSource).toContain("/screen?shared=1");
    expect(swSource).toContain("303");
    expect(swSource).toContain("__SW_MANIFEST");

    // No server route should exist for /share-target
    expect(fs.existsSync(path.join(process.cwd(), "app/share-target"))).toBe(false);
    expect(fs.existsSync(path.join(process.cwd(), "app/api/share-target"))).toBe(false);

    // next.config disables service worker generation outside production
    const nextCfg = fs.readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
    expect(nextCfg).toContain('disable: process.env.NODE_ENV !== "production"');
    expect(nextConfig).toBeDefined();
  });

  it("A9: global-error.tsx and not-found.tsx show friendly message and Back to home across en/ta/hi", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const first = render(
      <GlobalError error={new Error("root crash secret")} reset={vi.fn()} />
    );
    expect(
      screen.getByText("Something went wrong. Let's go back.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Back to home" })
    ).toBeInTheDocument();
    expect(errSpy).toHaveBeenCalledWith(
      "BharatByte app error:",
      "root crash secret"
    );
    first.unmount();

    for (const lang of ["en", "ta", "hi"] as const) {
      localStorage.setItem("bharatbyte_prefs_v1", JSON.stringify({ lang }));
      const view = render(<NotFound />);
      expect(screen.getByText(MESSAGES.pageNotFound[lang])).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: MESSAGES.backToHomeBtn[lang] })
      ).toBeInTheDocument();
      view.unmount();
    }
  });

  it("A10: GET /api/health returns db: 'down' on DB failure and never leaks URL, key, or password", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    setTestDb({
      execute: () =>
        Promise.reject(
          Object.assign(
            new Error("connect failed postgres://admin:supersecret@db.internal:5432/app"),
            { code: "ECONNREFUSED" }
          )
        ),
    });

    const res = await getHealth();
    expect(res.status).toBe(200);
    const bodyText = await res.text();
    expect(JSON.parse(bodyText)).toEqual({ ok: true, db: "down" });
    expect(bodyText).not.toContain("supersecret");
    expect(bodyText).not.toContain("db.internal");

    const logged = errorSpy.mock.calls.flat().join(" ");
    expect(logged).toContain("ECONNREFUSED");
    expect(logged).not.toContain("supersecret");
    expect(logged).not.toContain("postgres://");
  });

  it("A11: ScreenHelp renders the detected-words debug list only when showDebugWords is true", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      ms: 150,
      words: [
        { text: "Add", confidence: 95, box: { x: 10, y: 10, width: 40, height: 20 } },
        { text: "New", confidence: 94, box: { x: 55, y: 10, width: 40, height: 20 } },
        { text: "Address", confidence: 92, box: { x: 100, y: 10, width: 70, height: 20 } },
      ],
    });
    const blob = new Blob(["img"], { type: "image/png" });

    const hiddenView = render(
      <ScreenHelp
        imageBlob={blob}
        activeGuide={swiggyChangeAddressGuide}
        stepIndex={1}
        lang="en"
        showDebugWords={false}
      />
    );
    await screen.findByText("You're on the right screen. Tap the circled button.");
    expect(screen.queryByText(/Detected words debug/i)).toBeNull();
    hiddenView.unmount();

    render(
      <ScreenHelp
        imageBlob={blob}
        activeGuide={swiggyChangeAddressGuide}
        stepIndex={1}
        lang="en"
        showDebugWords={true}
      />
    );
    await screen.findByText("You're on the right screen. Tap the circled button.");
    expect(screen.getByText(/Detected words debug/i)).toBeInTheDocument();
  });
});
