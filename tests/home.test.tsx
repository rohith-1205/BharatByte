/**
 * Smoke test for the BharatByte home page setup.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import HomePage from "@/app/page";

describe("HomePage", () => {
  it("renders BharatByte heading and tagline", () => {
    render(<HomePage />);

    expect(
      screen.getByRole("heading", { name: "BharatByte" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Fewer 'How do I do this?' calls. More 'How are you?' calls."
      )
    ).toBeInTheDocument();
  });
});
