/**
 * Unit tests for FamilyHandoff scam messaging and demo preview without saved contact.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  buildHandoffMessage,
  FamilyHandoff,
} from "@/components/FamilyHandoff";

describe("FamilyHandoff scam messages and demo preview", () => {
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

  it("shows Priya (demo) and demo disclaimer without wa.me link when demoMode is true and no contact is saved", () => {
    render(
      <FamilyHandoff
        lang="en"
        stepName="x"
        situation="scam"
        demoMode
        contactName=""
        contactPhone=""
        contactConsent={false}
        onCancel={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    );

    expect(screen.getByText(/Priya \(demo\)/)).toBeInTheDocument();
    expect(screen.getByText(/nothing is sent/i)).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows No saved family contact prompt when demoMode is false and no contact is saved", () => {
    render(
      <FamilyHandoff
        lang="en"
        stepName="x"
        situation="scam"
        demoMode={false}
        contactName=""
        contactPhone=""
        contactConsent={false}
        onCancel={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    );

    expect(screen.getByText(/No saved family contact/i)).toBeInTheDocument();
  });
});
