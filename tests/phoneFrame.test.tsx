/**
 * Component tests for PhoneFrame and simulated Swiggy, WhatsApp, and Uber screens.
 */
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PhoneFrame } from "@/components/PhoneFrame";
import { AddressForm } from "@/components/screens/AddressForm";
import { UberRides } from "@/components/screens/UberRides";
import type { ScreenName } from "@/lib/types";

function InteractivePhoneHarness({
  initialScreen = "swiggy_home",
}: {
  initialScreen?: ScreenName;
}) {
  const [currentScreen, setCurrentScreen] = useState<ScreenName>(initialScreen);
  const targetByScreen: Partial<Record<ScreenName, string>> = {
    swiggy_home: "location_header",
    address_list: "add_address_btn",
    address_form: "save_address_btn",
    wa_chats: "chat_row_amma",
    wa_chat: "video_call_btn",
    wa_permission: "allow_btn",
    uber_home: "where_to",
    uber_search: "destination_result",
    uber_rides: "ride_auto",
  };

  return (
    <PhoneFrame
      screen={currentScreen}
      highlightTarget={targetByScreen[currentScreen] ?? null}
      onScreenChange={setCurrentScreen}
    />
  );
}

describe("PhoneFrame", () => {
  it("shows the practice-screen label and allows tapping through the full Swiggy address flow", async () => {
    render(<InteractivePhoneHarness initialScreen="swiggy_home" />);

    expect(
      screen.getByText("Practice screen, no real account")
    ).toBeInTheDocument();

    const locationBtn = document.getElementById("location_header");
    expect(locationBtn).toBeInTheDocument();
    expect(locationBtn?.closest("[data-highlighted='true']")).not.toBeNull();
    fireEvent.click(locationBtn!);

    expect(
      await screen.findByRole("heading", { name: "Select a location" })
    ).toBeInTheDocument();
    const addAddressBtn = document.getElementById("add_address_btn");
    expect(addAddressBtn?.closest("[data-highlighted='true']")).not.toBeNull();
    fireEvent.click(addAddressBtn!);

    expect(
      await screen.findByLabelText("House / Flat no.")
    ).toHaveAttribute("id", "house_input");
    fireEvent.click(document.getElementById("save_address_btn")!);

    expect(
      await screen.findByRole("heading", { name: "Address saved" })
    ).toBeInTheDocument();
  });

  it("navigates from PhoneHome through WhatsApp video call and Uber ride booking", async () => {
    render(<InteractivePhoneHarness initialScreen="phone_home" />);

    // Open WhatsApp from PhoneHome
    fireEvent.click(screen.getByRole("button", { name: "Open WhatsApp" }));
    fireEvent.click(document.getElementById("chat_row_amma")!);
    fireEvent.click(document.getElementById("video_call_btn")!);
    fireEvent.click(document.getElementById("allow_btn")!);

    expect(
      await screen.findByRole("heading", { name: "Calling Amma..." })
    ).toBeInTheDocument();

    // End -> Back to chats -> PhoneHome -> Open Uber
    fireEvent.click(screen.getByRole("button", { name: "End call" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to chats" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to phone home" }));

    fireEvent.click(screen.getByRole("button", { name: "Open Uber" }));
    fireEvent.click(document.getElementById("where_to")!);
    fireEvent.click(document.getElementById("destination_result")!);
    fireEvent.click(document.getElementById("ride_auto")!);
    fireEvent.click(screen.getByRole("button", { name: /Choose Auto/i }));
    fireEvent.click(document.getElementById("confirm_btn")!);

    expect(
      await screen.findByRole("heading", { name: "Ride confirmed" })
    ).toBeInTheDocument();
  });

  it("Swiggy AddressForm: map stage shows confirm_location_btn and hides the form; tapping 'Confirm & proceed' shows the form", () => {
    render(
      <AddressForm
        highlightTarget="confirm_location_btn"
        onSaveAddress={() => {}}
        onBack={() => {}}
      />
    );

    expect(document.getElementById("confirm_location_btn")).toBeInTheDocument();
    expect(screen.getByText("Search an area or address")).toBeInTheDocument();
    expect(document.getElementById("house_input")).toBeNull();
    expect(document.getElementById("save_address_btn")).toBeNull();

    fireEvent.click(document.getElementById("confirm_location_btn")!);

    expect(document.getElementById("confirm_location_btn")).toBeNull();
    expect(screen.getByLabelText("House / Flat no.")).toHaveAttribute(
      "id",
      "house_input"
    );
    expect(document.getElementById("save_address_btn")).toBeInTheDocument();
  });

  it("Uber UberRides: tapping Auto selects it and the ride list stays visible", () => {
    render(
      <UberRides
        highlightTarget="ride_auto"
        onConfirmRide={() => {}}
        onBack={() => {}}
      />
    );

    const bikeBtn = screen.getByRole("button", { name: /Bike Saver/i });
    fireEvent.click(bikeBtn);
    expect(bikeBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: /Choose Bike Saver/i })
    ).toBeInTheDocument();

    const autoBtn = document.getElementById("ride_auto")!;
    fireEvent.click(autoBtn);
    expect(autoBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: "Choose a ride" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Choose Auto/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Confirm pickup spot" })).toBeNull();
  });

  it("Uber UberRides: tapping Choose opens the pickup stage; setting highlightTarget to 'confirm_btn' also shows the pickup stage", () => {
    const { rerender } = render(
      <UberRides
        highlightTarget="ride_auto"
        onConfirmRide={() => {}}
        onBack={() => {}}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Choose Auto/i }));
    expect(
      screen.getByRole("heading", { name: "Confirm pickup spot" })
    ).toBeInTheDocument();
    expect(screen.getByText("Drag map to move pin")).toBeInTheDocument();
    expect(document.getElementById("confirm_btn")).toHaveTextContent(
      "Confirm pickup"
    );

    // Re-sync cleanly when highlightTarget changes: null returns to rides, confirm_btn opens pickup
    rerender(
      <UberRides
        highlightTarget={null}
        onConfirmRide={() => {}}
        onBack={() => {}}
      />
    );
    expect(screen.getByRole("heading", { name: "Choose a ride" })).toBeInTheDocument();

    rerender(
      <UberRides
        highlightTarget="confirm_btn"
        onConfirmRide={() => {}}
        onBack={() => {}}
      />
    );
    expect(
      screen.getByRole("heading", { name: "Confirm pickup spot" })
    ).toBeInTheDocument();
    expect(document.getElementById("confirm_btn")).toHaveTextContent(
      "Confirm pickup"
    );
  });
});
