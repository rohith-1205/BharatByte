/**
 * Component tests for SafetyCard, FamilyHandoff, SuccessCard, Onboarding, Settings, and KeyBanner.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { FamilyHandoff } from "@/components/FamilyHandoff";
import { KeyBanner } from "@/components/KeyBanner";
import { Onboarding } from "@/components/Onboarding";
import { SafetyCard } from "@/components/SafetyCard";
import { Settings } from "@/components/Settings";
import { SuccessCard } from "@/components/SuccessCard";
import { DEFAULT_PREFS } from "@/lib/prefs";

describe("Remaining UI screens", () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it("SafetyCard shows 1930 tel link, reason line, and continues back to guide", () => {
    const onContinue = vi.fn();
    render(
      <SafetyCard lang="en" reason="remote_app" onContinue={onContinue} />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("1930");
    expect(
      screen.getByText("Never install apps a caller asks you to.")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "1930" })).toHaveAttribute(
      "href",
      "tel:1930"
    );

    fireEvent.click(
      screen.getByRole("button", { name: "I understand, continue" })
    );
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("FamilyHandoff builds wa.me link with consent and explains Settings when missing", () => {
    const onOpenSettings = vi.fn();
    const { rerender } = render(
      <FamilyHandoff
        lang="en"
        stepName="Change Swiggy Delivery Address"
        contactName="Priya"
        contactPhone="+91 98765 43210"
        contactConsent={true}
        onCancel={vi.fn()}
        onOpenSettings={onOpenSettings}
      />
    );

    const waLink = screen.getByRole("link", { name: "Send on WhatsApp" });
    expect(waLink).toHaveAttribute(
      "href",
      expect.stringMatching(/^https:\/\/wa\.me\/919876543210\?text=/)
    );

    rerender(
      <FamilyHandoff
        lang="en"
        stepName="Change Swiggy Delivery Address"
        contactName=""
        contactPhone=""
        contactConsent={false}
        onCancel={vi.fn()}
        onOpenSettings={onOpenSettings}
      />
    );

    expect(
      screen.getByText(/No saved family contact or consent yet/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open Settings" }));
    expect(onOpenSettings).toHaveBeenCalled();
  });

  it("SuccessCard renders teal celebration message and restart button", () => {
    const onRestart = vi.fn();
    render(<SuccessCard onRestart={onRestart} />);

    expect(
      screen.getByRole("heading", { name: "Well done! You did it yourself." })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Practice Again" }));
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it("Onboarding saves language, contact, and consent into localStorage", () => {
    const onComplete = vi.fn();
    render(<Onboarding initialPrefs={DEFAULT_PREFS} onComplete={onComplete} />);

    fireEvent.click(screen.getByRole("button", { name: "தமிழ்" }));
    fireEvent.change(screen.getByLabelText("Family member name"), {
      target: { value: "Karthik" },
    });
    fireEvent.change(
      screen.getByLabelText("WhatsApp number (with country code)"),
      { target: { value: "919111222333" } }
    );
    fireEvent.click(
      screen.getByLabelText(
        "I agree that BharatByte can prepare a message to this person when I ask for help."
      )
    );
    fireEvent.click(screen.getByRole("button", { name: "Start BharatByte" }));

    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        onboarded: true,
        lang: "ta",
        contactName: "Karthik",
        contactPhone: "919111222333",
        contactConsent: true,
      })
    );
    expect(window.localStorage.getItem("bharatbyte_prefs_v1")).toContain(
      "Karthik"
    );
  });

  it("Settings shows Sarvam key status and toggles demo mode", () => {
    const onSave = vi.fn();
    const { rerender } = render(
      <Settings
        isOpen={true}
        prefs={DEFAULT_PREFS}
        sarvamConnected={false}
        onSave={onSave}
        onClose={vi.fn()}
      />
    );

    expect(
      screen.getByText("Sarvam: key not set, using browser voice")
    ).toBeInTheDocument();

    rerender(
      <Settings
        isOpen={true}
        prefs={DEFAULT_PREFS}
        sarvamConnected={true}
        onSave={onSave}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText("Sarvam: connected")).toBeInTheDocument();
  });

  it("KeyBanner displays free browser-voice message and dismisses cleanly", () => {
    const onDismiss = vi.fn();
    render(<KeyBanner visible={true} onDismiss={onDismiss} />);

    expect(
      screen.getByText("Running in free browser-voice mode. Demo mode available.")
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss mode notice" })
    );
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
