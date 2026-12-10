/**
 * Unit tests for FamilyHandoff scam messaging and the prompt shown without a saved contact.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  buildHandoffMessage,
  FamilyHandoff,
} from "@/components/FamilyHandoff";

describe("FamilyHandoff scam messages and missing contact", () => {
  it("formats scam handoff messages in en, ta, and hi without app step leakage", () => {
    const enMsg = buildHandoffMessage("en", "Swiggy", "Swiggy home screen", "scam");
    expect(enMsg).toContain("OTP");
    expect(enMsg).not.toContain("Swiggy");

    const taMsg = buildHandoffMessage("ta", "Swiggy", "Swiggy home screen", "scam");
    expect(taMsg).toContain("OTP");

    const hiMsg = buildHandoffMessage("hi", "Swiggy", "Swiggy home screen", "scam");
    expect(hiMsg).toContain("OTP");

    const stuckMsg = buildHandoffMessage("en", "Swiggy", "saved addresses screen");
    expect(stuckMsg).toContain("Swiggy");
    expect(stuckMsg).toContain("saved addresses screen");
  });

  it("shows No saved family contact prompt when no contact is saved", () => {
    render(
      <FamilyHandoff
        lang="en"
        stepName="x"
        situation="scam"
        contactName=""
        contactPhone=""
        contactConsent={false}
        onCancel={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    );

    expect(screen.getByText(/No saved family contact/i)).toBeInTheDocument();
    // No WhatsApp link without a saved contact and consent (Connect link is shown instead).
    expect(screen.queryByRole("link", { name: /WhatsApp/i })).toBeNull();
    expect(screen.getByRole("link", { name: "Connect" })).toHaveAttribute(
      "href",
      "/connect"
    );
  });
});
