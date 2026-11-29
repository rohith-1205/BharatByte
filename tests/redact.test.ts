/**
 * Unit tests for 4-to-8 digit redaction utility.
 */
import { describe, expect, it } from "vitest";
import { redact } from "@/lib/redact";

describe("redact", () => {
  it("redacts 4-to-8 digit OTPs and PINs", () => {
    expect(redact("My OTP is 4829")).toBe("My OTP is [REDACTED]");
    expect(redact("PIN is 600020 and code is 12345678")).toBe(
      "PIN is [REDACTED] and code is [REDACTED]"
    );
  });

  it("redacts digits separated by spaces or dashes", () => {
    expect(redact("The OTP is 4 8 2 9")).toBe("The OTP is [REDACTED]");
    expect(redact("Code: 123-456")).toBe("Code: [REDACTED]");
    expect(redact("PIN 12 34 56 78")).toBe("PIN [REDACTED]");
  });

  it("leaves normal sentences, short house numbers, and 10-digit numbers unchanged", () => {
    expect(redact("Deliver to Flat 22, Block 105, Gandhi Road")).toBe(
      "Deliver to Flat 22, Block 105, Gandhi Road"
    );
    expect(redact("Call 9876543210 if needed")).toBe(
      "Call 9876543210 if needed"
    );
    expect(redact("Tap Save address at the bottom")).toBe(
      "Tap Save address at the bottom"
    );
  });
});
