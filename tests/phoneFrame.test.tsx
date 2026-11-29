/**
 * Component tests for PhoneFrame and simulated Swiggy screens.
 */
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PhoneFrame } from "@/components/PhoneFrame";
import type { ScreenName } from "@/lib/types";

function InteractivePhoneHarness() {
  const [currentScreen, setCurrentScreen] = useState<ScreenName>("swiggy_home");
  const targetByScreen: Record<ScreenName, string | null> = {
    swiggy_home: "location_header",
    address_list: "add_address_btn",
    address_form: "save_address_btn",
    saved: null,
  };

  return (
    <PhoneFrame
      screen={currentScreen}
      highlightTarget={targetByScreen[currentScreen]}
      onScreenChange={setCurrentScreen}
    />
  );
}

describe("PhoneFrame", () => {
  it("shows the demonstration disclaimer and allows tapping through the full address flow", async () => {
    render(<InteractivePhoneHarness />);

    expect(
      screen.getByText("Simulated app for demonstration")
    ).toBeInTheDocument();

    // SwiggyHome: location_header is highlighted
    const locationBtn = document.getElementById("location_header");
    expect(locationBtn).toBeInTheDocument();
    expect(locationBtn?.closest("[data-highlighted='true']")).not.toBeNull();
    fireEvent.click(locationBtn!);

    // AddressList: Select a location -> tap Add address
    expect(
      await screen.findByRole("heading", { name: "Select a location" })
    ).toBeInTheDocument();
    const addAddressBtn = document.getElementById("add_address_btn");
    expect(addAddressBtn).toBeInTheDocument();
    expect(addAddressBtn?.closest("[data-highlighted='true']")).not.toBeNull();
    fireEvent.click(addAddressBtn!);

    // AddressForm: House / Flat no. + Area / Landmark -> tap Save address
    expect(
      await screen.findByLabelText("House / Flat no.")
    ).toHaveAttribute("id", "house_input");
    expect(screen.getByLabelText("Area / Landmark")).toBeInTheDocument();
    const saveBtn = document.getElementById("save_address_btn");
    expect(saveBtn).toBeInTheDocument();
    fireEvent.click(saveBtn!);

    // Saved: green confirmation "Address saved"
    expect(
      await screen.findByRole("heading", { name: "Address saved" })
    ).toBeInTheDocument();
  });
});
