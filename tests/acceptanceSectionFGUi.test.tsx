/**
 * Acceptance UI test for F3: PairingScreen displays "Please wait a minute and try again."
 * when /api/pair returns 429 rate_limited.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("qrcode", () => ({
  default: { toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,ok") },
}));

import { PairingScreen } from "@/components/family/PairingScreen";

describe("Section F acceptance UI check (F3 rate limit)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("F3: PairingScreen shows 'Please wait a minute and try again.' on 429", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: "rate_limited", message: "Too many codes" },
          }),
          { status: 429 }
        )
      )
    );

    render(
      <PairingScreen
        elder={{
          id: "11111111-1111-4111-8111-111111111111",
          displayName: "Amma",
          language: "ta",
          status: "not_paired",
          pairedAt: null,
        }}
        onClose={vi.fn()}
        onConnected={vi.fn()}
      />
    );

    expect(
      await screen.findByText("Please wait a minute and try again.")
    ).toBeInTheDocument();
  });
});
