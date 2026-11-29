/**
 * Component tests for optional "Share a screenshot" button inside the "What do you see?" step.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => false),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);

import HomePage from "@/app/page";

describe("Share a screenshot UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({
        onboarded: true,
        lang: "en",
        contactName: "",
        contactPhone: "",
        contactConsent: false,
        demoMode: false,
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("hides 'Share a screenshot' when vision is false, shows it when true, and jumps to matched step", async () => {
    // 1. When vision is false -> hidden even in awaiting_screen
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ sarvam: false, llm: false, vision: false }),
          { status: 200 }
        )
      )
    );

    const { unmount } = render(<HomePage />);
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    fireEvent.change(screen.getByPlaceholderText("Type what you want to say"), {
      target: { value: "change address" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send typed message" }));
    await waitFor(() =>
      expect(
        screen.getAllByText(/Tap the location name/i).length
      ).toBeGreaterThan(0)
    );

    fireEvent.change(screen.getByPlaceholderText("Type what you want to say"), {
      target: { value: "i'm stuck" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send typed message" }));
    await waitFor(() =>
      expect(
        screen.getAllByText(/What do you see on the screen now/i).length
      ).toBeGreaterThan(0)
    );
    expect(
      screen.queryByRole("button", { name: "Share a screenshot" })
    ).not.toBeInTheDocument();
    unmount();

    // 2. When llm && vision are true -> shown in awaiting_screen and feeds visible_words into screen matcher
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/status")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({ sarvam: false, llm: true, vision: true }),
              { status: 200 }
            )
          );
        }
        if (url.includes("/api/vision")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                visible_words: [
                  "Saved addresses",
                  "Home",
                  "Work",
                  "Add address",
                ],
              }),
              { status: 200 }
            )
          );
        }
        return Promise.resolve(new Response("{}", { status: 404 }));
      })
    );

    render(<HomePage />);
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );

    fireEvent.change(screen.getByPlaceholderText("Type what you want to say"), {
      target: { value: "change address" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send typed message" }));
    await waitFor(() =>
      expect(
        screen.getAllByText(/Tap the location name/i).length
      ).toBeGreaterThan(0)
    );

    fireEvent.change(screen.getByPlaceholderText("Type what you want to say"), {
      target: { value: "i'm stuck" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send typed message" }));

    expect(
      await screen.findByRole("button", { name: "Share a screenshot" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Your screenshot is only used to find your step and is not saved."
      )
    ).toBeInTheDocument();

    const fileInput = screen.getByLabelText("Choose screenshot image");
    const mockFile = new File(["pngbytes"], "swiggy.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() =>
      expect(
        screen.getAllByText(/Got it, you are on the saved addresses screen/i)
          .length
      ).toBeGreaterThan(0)
    );
    expect(screen.getByText("Step 2 of 4")).toBeInTheDocument();
  }, 15000);
});
