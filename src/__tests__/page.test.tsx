/**
 * Component integration test for BharatBytePage:
 * verifies simulated Swiggy disclosure, full address-change flow,
 * screen recovery, scam warning banner, and WhatsApp family draft modal.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import BharatBytePage from "@/app/page";

describe("BharatBytePage", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          openai: "key not set",
          gemini: "key not set",
          mode: "offline-rule-based",
        }),
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("completes the simulated Swiggy address change flow and shows scam + WhatsApp tools", async () => {
    render(<BharatBytePage />);

    // Confirms simulated phone disclosure & key-not-set status
    expect(
      screen.getByText(/Practice Phone • Simulated Swiggy/i)
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/Offline Mode \(No Keys Needed\)/i)).toBeInTheDocument();
    });

    // Step 1 -> Tap top address bar on simulated Swiggy home
    fireEvent.click(screen.getByRole("button", { name: /14, Anna Salai/i }));
    expect(screen.getByText(/Step 2 of 5/i)).toBeInTheDocument();

    // Step 2 -> Tap Add New Address (wait for Framer Motion transition)
    fireEvent.click(
      await screen.findByRole("button", { name: /\+ Add New Address/i })
    );
    expect(screen.getByText(/Step 3 of 5/i)).toBeInTheDocument();

    // Step 3 -> Confirm Location
    fireEvent.click(
      await screen.findByRole("button", { name: /Confirm Location/i })
    );
    expect(screen.getByText(/Step 4 of 5/i)).toBeInTheDocument();

    // Step 4 -> Save Address
    fireEvent.click(
      await screen.findByRole("button", { name: /Save Address/i })
    );
    expect(screen.getByText(/Step 5 of 5/i)).toBeInTheDocument();
    expect(await screen.findByText(/Address Updated!/i)).toBeInTheDocument();

    // Trigger scam warning via sample phrase
    fireEvent.click(
      screen.getByRole("button", { name: /Test Scam: OTP asked/i })
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Never Share OTP or PIN/i
    );

    // Open WhatsApp family draft from scam alert
    fireEvent.click(
      screen.getByRole("button", { name: /Alert Family on WhatsApp/i })
    );
    expect(
      screen.getByText(/WhatsApp Draft for Family/i)
    ).toBeInTheDocument();
  });
});
