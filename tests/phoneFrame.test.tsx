/**
 * Component tests for PhoneFrame and simulated Swiggy, WhatsApp, and Uber screens.
 */
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PhoneFrame } from "@/components/PhoneFrame";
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
    uber_rides: "confirm_btn",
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
  it("shows the demonstration disclaimer and allows tapping through the full Swiggy address flow", async () => {
    render(<InteractivePhoneHarness initialScreen="swiggy_home" />);

    expect(
      screen.getByText("Simulated app for demonstration")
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
    fireEvent.click(document.getElementById("confirm_btn")!);

    expect(
      await screen.findByRole("heading", { name: "Ride confirmed" })
    ).toBeInTheDocument();
  });
});
